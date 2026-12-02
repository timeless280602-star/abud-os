// RC22 Mac parity: network diagnostics, app integration and window control adapters for macOS.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseDefaultGateway, parsePingRtt, macNetworkProbe, type MacNetPort } from '../electron/mac-network';
import { discoverMacApps, applicationReport, applicationCommand, launchApplication } from '../electron/application-integration';
import { runNetwork } from '../electron/network-intelligence';
import { rankWindows } from '../electron/window-control';
import { MAC_HELPER_MODES } from '../electron/desktop-tools';
import { capabilities } from '../electron/platform';

const ROUTE = `   route to: default\ndestination: default\n       mask: default\n    gateway: 192.168.1.1\n  interface: en0\n      flags: <UP,GATEWAY,DONE,STATIC,PRCLONING>\n`;
const PING_OK = `PING 192.168.1.1 (192.168.1.1): 56 data bytes\n64 bytes from 192.168.1.1: icmp_seq=0 ttl=64 time=3.412 ms\n\n--- 192.168.1.1 ping statistics ---\n1 packets transmitted, 1 packets received, 0.0% packet loss\n`;

describe('macOS network probes', () => {
  it('parses one default IPv4 gateway and refuses ambiguous or odd ones', () => {
    expect(parseDefaultGateway(ROUTE)).toBe('192.168.1.1');
    expect(parseDefaultGateway(ROUTE + '    gateway: 10.0.0.1\n')).toBeNull();
    expect(parseDefaultGateway('    gateway: fe80::1%en0\n')).toBeNull();
    expect(parseDefaultGateway('    gateway: 127.0.0.1\n')).toBeNull();
    expect(parseDefaultGateway('')).toBeNull();
  });
  it('parses ping round-trip time and treats failures as lost', () => {
    expect(parsePingRtt(PING_OK, 0)).toBe(3);
    expect(parsePingRtt('Request timeout for icmp_seq 0', 2)).toBeNull();
    expect(parsePingRtt('time=5000.0 ms', 0)).toBeNull();
  });
  const port = (over: Partial<MacNetPort> = {}): MacNetPort & { calls: string[][] } => {
    const calls: string[][] = [];
    return {
      calls,
      run: async (cmd, args) => { calls.push([cmd, ...args]); return cmd === '/sbin/route' ? { code: 0, out: ROUTE } : { code: 0, out: PING_OK }; },
      resolve: async () => true,
      sleep: async () => {},
      ...over,
    };
  };
  it('pings only the fixed targets, five times, with absolute binaries', async () => {
    const p = port();
    expect(await macNetworkProbe('network-gateway', new AbortController().signal, p)).toEqual([3, 3, 3, 3, 3]);
    expect(p.calls[0]).toEqual(['/sbin/route', '-n', 'get', 'default']);
    expect(p.calls.slice(1).every((c) => c[0] === '/sbin/ping' && c.at(-1) === '192.168.1.1')).toBe(true);
    const q = port();
    await macNetworkProbe('network-public', new AbortController().signal, q);
    expect(q.calls.every((c) => c.at(-1) === '1.1.1.1')).toBe(true);
    expect(await macNetworkProbe('network-dns', new AbortController().signal, port({ resolve: async () => { throw Error('x'); } }))).toBe(false);
  });
  it('no unique gateway gives null, and the shared report accepts the macOS samples', async () => {
    expect(await macNetworkProbe('network-gateway', new AbortController().signal, port({ run: async () => ({ code: 0, out: '' }) }))).toBeNull();
    const p = port();
    const report = await runNetwork('internet', { guard: () => {}, probe: (m) => macNetworkProbe(m, new AbortController().signal, p) });
    expect(report).toMatch(/Gateway IPv4: 5\/5/);
    expect(report).toMatch(/resolusi IPv4 berhasil/);
    expect(report).not.toMatch(/192\.168/);
  });
  it('stops when cancelled', async () => {
    const c = new AbortController(); c.abort();
    await expect(macNetworkProbe('network-public', c.signal, port())).rejects.toThrow();
  });
});

describe('macOS app integration', () => {
  const have = new Set(['/Applications/Google Chrome.app', '/System/Applications/Calculator.app', '/System/Applications/TextEdit.app', '/Users/bara/Applications/Spotify.app']);
  const fs = { bundle: (p: string) => have.has(p), real: (p: string) => p };
  it('finds the fixed .app bundles and opens them with /usr/bin/open -a', () => {
    const apps = discoverMacApps('/Users/bara', fs);
    expect(apps.map((a) => a.id).sort()).toEqual(['calculator', 'chrome', 'notepad', 'spotify']);
    const chrome = apps.find((a) => a.id === 'chrome')!;
    expect(chrome.exe).toBe('/usr/bin/open');
    expect(chrome.args).toEqual(['-a', '/Applications/Google Chrome.app']);
    expect(apps.find((a) => a.id === 'notepad')!.label).toBe('TextEdit');
  });
  it('refuses symlinks that escape the Applications folder and odd home paths', () => {
    expect(discoverMacApps(undefined, { ...fs, real: (p) => (p.endsWith('Chrome.app') ? '/tmp/evil.app' : p) }).some((a) => a.id === 'chrome')).toBe(false);
    expect(discoverMacApps('relative/home', fs).some((a) => a.id === 'spotify')).toBe(false);
    expect(discoverMacApps('/Users/../etc', fs).some((a) => a.id === 'spotify')).toBe(false);
  });
  it('reports with Mac names and launches without a Windows-only Discord check', async () => {
    const apps = discoverMacApps('/Users/bara', fs);
    const r = applicationReport(apps, true);
    expect(r).toMatch(/TextEdit — ditemukan/);
    expect(r).toMatch(/\/Applications/);
    expect(applicationCommand('/apps open TextEdit')).toEqual({ kind: 'launch', id: 'notepad' });
    let launched = 0;
    const out = await launchApplication('chrome', { guard: () => {}, discover: () => discoverMacApps('/Users/bara', fs), approve: async () => true, launch: async () => { launched++; } });
    expect(launched).toBe(1);
    expect(out).toMatch(/diterima macOS/);
  });
});

describe('macOS window control', () => {
  it('the JXA helper implements the agent modes with Accessibility, AXPress and secure-field exclusion', () => {
    const src = readFileSync('electron/macos.js', 'utf8');
    for (const m of ['agent-list', 'agent-inspect', 'agent-focus', 'agent-click']) {
      expect(MAC_HELPER_MODES.has(m)).toBe(true);
      expect(src).toContain(`request.mode === '${m}'`);
    }
    expect(src).toMatch(/AXPress/);
    expect(src).toMatch(/AXSecureTextField/);
    expect(src).toMatch(/\[kolom teks\]/);
    expect(src).not.toMatch(/doShellScript|\$\.system|NSTask/);
  });
  it('Mac app keys match the same way as Windows ones', () => {
    const items = [{ id: 'w1', app: 'textedit', title: 'Catatan.txt' }, { id: 'w2', app: 'safari', title: 'Berita' }];
    expect(rankWindows(items, 'notepad').map((w) => w.id)).toEqual(['w1']);
    expect(rankWindows(items, 'safari').map((w) => w.id)).toEqual(['w2']);
  });
  it('capability table now lists the four macOS adapters', () => {
    const mac = capabilities('darwin', '21.3.0');
    for (const c of ['networkDiagnostics', 'appIntegration', 'windowControl', 'visionAnalysis'] as const) expect(mac[c].available).toBe(true);
    expect(mac.windowControl.permission).toBe('accessibility');
    expect(mac.meetingSystemAudio.available).toBe(false);
  });
});
