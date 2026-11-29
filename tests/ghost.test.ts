import { describe, expect, it } from 'vitest';
import { ghostAllows, ghostCommand, installGhostFetch, isLocalHost, GHOST_ERROR } from '../electron/ghost';

describe('isLocalHost / ghostAllows', () => {
  it('allows this computer and the home network', () => {
    for (const h of ['localhost', '127.0.0.1', '10.0.0.5', '172.16.1.1', '172.31.255.1', '192.168.1.10', '169.254.1.1', '::1', '[::1]', 'fd12:3456::1', 'fe80::1', 'nas.local', 'router.lan', '::ffff:192.168.1.2']) expect(isLocalHost(h), h).toBe(true);
  });
  it('blocks the internet, including look-alikes', () => {
    for (const h of ['api.groq.com', '8.8.8.8', '172.32.0.1', '100.64.0.1', '192.169.1.1', 'localhost.evil.com', '127.0.0.1.nip.io', '2001:4860::8888', '999.1.1.1', '']) expect(isLocalHost(h), h).toBe(false);
  });
  it('treats non-network schemes as local', () => {
    expect(ghostAllows('file:///C:/x.html')).toBe(true);
    expect(ghostAllows('data:text/plain,hi')).toBe(true);
    expect(ghostAllows('http://127.0.0.1:11434/api/tags')).toBe(true);
    expect(ghostAllows('https://api.groq.com/openai/v1')).toBe(false);
    expect(ghostAllows('wss://example.com')).toBe(false);
    expect(ghostAllows('not a url')).toBe(false);
  });
});

describe('installGhostFetch', () => {
  it('refuses internet calls only while on, and installs once', async () => {
    let on = true; const seen: string[] = [];
    const g = { fetch: (async (u: string) => { seen.push(String(u)); return new Response('ok'); }) as unknown as typeof fetch };
    installGhostFetch(() => on, g); const first = g.fetch; installGhostFetch(() => on, g);
    expect(g.fetch).toBe(first);
    await expect(g.fetch('https://api.groq.com/x')).rejects.toThrow(GHOST_ERROR);
    await expect(g.fetch(new URL('https://example.com'))).rejects.toThrow(/Mode Hantu/);
    expect((await g.fetch('http://127.0.0.1:11434/api/tags')).ok).toBe(true);
    on = false;
    expect((await g.fetch('https://api.groq.com/x')).ok).toBe(true);
    expect(seen).toEqual(['http://127.0.0.1:11434/api/tags', 'https://api.groq.com/x']);
  });
});

describe('ghostCommand', () => {
  it('reads on, off and status', () => {
    expect(ghostCommand('mode hantu')).toBe('on');
    expect(ghostCommand('Bud, aktifkan mode hantu!')).toBe('on');
    expect(ghostCommand('ghost mode on')).toBe('on');
    expect(ghostCommand('matikan mode hantu')).toBe('off');
    expect(ghostCommand('mode hantu off')).toBe('off');
    expect(ghostCommand('status mode hantu')).toBe('status');
    expect(ghostCommand('apa itu mode hantu?')).toBeUndefined();
  });
});

import { toolEnabled, allowedSkillGroups } from '../electron/skill-catalog';
describe('Ghost Mode hides internet tools from the AI', () => {
  const p = { enableTools: true, skillBrowser: true, skillFiles: true, skillMemory: true, skillDocuments: true, enableScreen: true, computerUse: true, enableTyping: true, webEnabled: true };
  it('turns off web tools and the browser skill group only', () => {
    for (const t of ['search_web', 'open_url', 'current_weather']) { expect(toolEnabled(t, p, false), t).toBe(true); expect(toolEnabled(t, { ...p, ghostMode: true }, false), t).toBe(false); }
    expect(toolEnabled('create_note', { ...p, ghostMode: true }, false)).toBe(true);
    expect(allowedSkillGroups({ ...p, ghostMode: true })).toEqual(['files', 'memory']);
  });
});
