// Platform Adapter Layer v1: capability table, macOS helper runner, alarm command per OS.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, chmodSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { macMajor, capabilities, supports, platformsFor } from '../electron/platform';
import { macCommand, MAC_HELPER_MODES } from '../electron/desktop-tools';
import { alarmCommand } from '../electron/alarm-player';
import { validateForeground } from '../electron/context-awareness';

describe('capability table', () => {
  it('Windows keeps every existing capability; macOS gains active window, typing, alarm and voice', () => {
    for (const s of Object.values(capabilities('win32'))) expect(s.available).toBe(true);
    for (const c of ['activeWindow', 'typing', 'alarmSound', 'localTts', 'screenCapture'] as const) expect(supports(c, 'darwin')).toBe(true);
    expect(supports('gpuTelemetry', 'darwin', '21.3.0')).toBe(true);
    for (const c of ['meetingSystemAudio'] as const) {
      expect(supports(c, 'darwin', '21.3.0')).toBe(false);
      expect(capabilities('darwin', '21.3.0')[c].note.length).toBeGreaterThan(10);
    }
    expect(capabilities('darwin').typing.permission).toBe('accessibility');
    expect(platformsFor('activeWindow')).toBe('Windows atau macOS');
    expect(platformsFor('visionAnalysis')).toBe('Windows atau macOS');
    expect(platformsFor('gpuTelemetry')).toBe('Windows atau macOS');
    expect(supports('activeWindow', 'linux')).toBe(false);
  });
});

describe('macOS helper', () => {
  const fake = (body: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'abud-osa-'));
    const exe = join(dir, 'osascript');
    writeFileSync(exe, '#!/bin/sh\n' + body + '\n');
    chmodSync(exe, 0o755);
    const helper = join(dir, 'macos.js');
    writeFileSync(helper, '// helper');
    return { exe, helper };
  };
  it('is valid JavaScript and implements exactly the modes the runner allows', () => {
    execFileSync(process.execPath, ['--check', 'electron/macos.js']);
    const src = readFileSync('electron/macos.js', 'utf8');
    for (const m of MAC_HELPER_MODES) expect(src).toContain(`request.mode === '${m}'`);
    expect(src).toMatch(/AXSecureTextField/);
    expect(src).not.toMatch(/doShellScript|\$\.system|NSTask/);
  });
  it.skipIf(process.platform === 'win32')('passes the request as JSON and returns the value', async () => {
    const { exe, helper } = fake('[ "$1" = "-l" ] && [ "$2" = "JavaScript" ] && printf \'{"ok":true,"value":{"app":"safari","echo":%s}}\' "$4"');
    expect(await macCommand(helper, { mode: 'context-foreground', includeTitle: false }, undefined, exe)).toEqual({ app: 'safari', echo: { mode: 'context-foreground', includeTitle: false } });
  });
  it.skipIf(process.platform === 'win32')('reports helper errors and the Automation permission plainly', async () => {
    const err = fake('echo \'{"ok":false,"error":"Mengetik di Mac memerlukan izin Accessibility."}\'');
    await expect(macCommand(err.helper, { mode: 'type', target: {}, text: 'x' }, undefined, err.exe)).rejects.toThrow(/Accessibility/);
    const denied = fake('echo "execution error: Not authorized to send Apple events to System Events. (-1743)" >&2; exit 1');
    await expect(macCommand(denied.helper, { mode: 'list' }, undefined, denied.exe)).rejects.toThrow(/Automation/);
  });
  it('refuses Windows-only modes before starting anything', async () => {
    await expect(macCommand('/nonexistent/macos.js', { mode: 'meeting-join' })).rejects.toThrow(/belum tersedia di macOS/);
    await expect(macCommand('/nonexistent/macos.js', { mode: 'network-dns' })).rejects.toThrow(/belum tersedia di macOS/);
  });
  it('macOS app keys from the helper pass the context allowlist', () => {
    const src = readFileSync('electron/macos.js', 'utf8');
    const keys = [...src.matchAll(/'[\w.-]+': '(\w+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(15);
    for (const app of keys) expect(validateForeground({ app }, false)).toEqual({ app });
  });
});

describe('alarm sound', () => {
  it('uses afplay on macOS, the existing PowerShell player on Windows, paplay on Linux', () => {
    expect(alarmCommand('darwin', '/t/a.wav')).toEqual({ exe: '/usr/bin/afplay', args: ['/t/a.wav'] });
    const w = alarmCommand('win32', 'C:\\t\\a.wav', { SystemRoot: 'C:\\Windows' })!;
    expect(w.exe).toMatch(/powershell\.exe$/);
    expect(w.env?.ABUD_ALARM_WAV).toBe('C:\\t\\a.wav');
    expect(alarmCommand('linux', '/t/a.wav')?.exe).toBe('paplay');
    expect(alarmCommand('aix', '/t/a.wav')).toBeUndefined();
  });
  it('windows.ps1 stays ASCII so PowerShell 5.1 parses it without a BOM', () => {
    expect(readFileSync('electron/windows.ps1', 'utf8')).not.toMatch(/[^\x00-\x7F]/);
  });
  it('macOS system audio for meetings: macOS 13+ yes, macOS 12 says why', () => {
    expect(macMajor('21.3.0')).toBe(12);
    expect(macMajor('22.1.0')).toBe(13);
    expect(supports('meetingSystemAudio', 'darwin', '21.3.0')).toBe(false);
    expect(capabilities('darwin', '21.3.0').meetingSystemAudio.note).toMatch(/BlackHole/);
    expect(supports('meetingSystemAudio', 'darwin', '24.6.0')).toBe(true);
    expect(capabilities('darwin', '24.6.0').meetingSystemAudio.permission).toBe('screen');
    expect(supports('meetingSystemAudio', 'win32')).toBe(true);
  });
});
