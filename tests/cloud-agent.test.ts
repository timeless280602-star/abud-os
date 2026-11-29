import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GroqHybrid } from '../electron/groq-hybrid';
import { GroqCooldown } from '../electron/smart-router';
import { selectCloudTools, cloudToolResult, cloudAgentWire, cloudAgentAllowed, commonApp, builtinAppTarget, CLOUD_AGENT_EXCLUDED } from '../electron/cloud-agent';
import { toolDefinitions, validateAction } from '../electron/actions';
import { macBrowserCommand } from '../electron/desktop-tools';
import { commandDeflection } from '../shared/intel/response-guard';

const names = (text: string, limit?: number) => selectCloudTools(text, toolDefinitions, limit).map(t => t.function.name);

describe('cloud agent tool selection', () => {
  it('offers the app tools for a natural "open app" request', () => {
    const n = names('tolong bukain spotify dong');
    expect(n).toContain('open_installed_app');
    expect(n).toContain('current_time');
  });
  it('offers reminders for "ingetin jam 7"', () => {
    expect(names('ingetin gue jam 7 malam buat minum obat')).toEqual(expect.arrayContaining(['set_reminder', 'current_time']));
  });
  it('offers notes, files, web and weather where they fit', () => {
    expect(names('simpenin di notes ya')).toContain('create_note');
    expect(names('buka file laporan keuangan.xlsx')).toContain('open_file');
    expect(names('putar lagu lofi di youtube')).toContain('search_web');
    expect(names('cuaca jakarta hari ini gimana')).toContain('current_weather');
  });
  it('never sends live-screen vision or private cross-session memory', () => {
    for (const t of ['jelasin layar gue', 'ingat obrolan kemarin', 'tolong apa aja']) for (const x of CLOUD_AGENT_EXCLUDED) expect(names(t)).not.toContain(x);
  });
  it('falls back to a general toolkit for an unrecognised action, and caps the count', () => {
    const n = names('urusin dong yang tadi');
    expect(n.length).toBeGreaterThan(2);
    expect(names('buka file catatan jadwal cuaca youtube spotify timer ram screenshot csv', 5)).toHaveLength(5);
  });
  it('keeps only tools that were enabled', () => {
    const only = toolDefinitions.filter(t => t.function.name === 'create_note');
    expect(selectCloudTools('bukain spotify', only).every(t => t.function.name === 'create_note')).toBe(true);
  });
});

describe('what leaves the device', () => {
  it('replaces tool results that look like credentials', () => {
    const r = JSON.parse(cloudToolResult(JSON.stringify({ ok: true, result: 'api_key=sk-proj-abcdefghijklmnopqrstu' })));
    expect(r).toMatchObject({ ok: true, redacted: true });
  });
  it('caps long tool results', () => {
    expect(cloudToolResult('x'.repeat(9000)).length).toBeLessThan(3600);
  });
  it('screens only tool messages', () => {
    const w = cloudAgentWire([{ role: 'user', content: 'halo' }, { role: 'tool', content: 'password: hunter22' }]);
    expect(w[0].content).toBe('halo');
    expect(w[1].content).toMatch(/redacted/);
  });
  it('gate: no local agent, tools and cloud on, desktop, setting not off', () => {
    const base = { enableTools: true, cloudChat: true, remote: false, imported: false, provider: true, localReady: false, text: 'bukain spotify' };
    expect(cloudAgentAllowed(base)).toBe(true);
    expect(cloudAgentAllowed({ ...base, localReady: true })).toBe(false);
    expect(cloudAgentAllowed({ ...base, cloudAgent: false })).toBe(false);
    expect(cloudAgentAllowed({ ...base, remote: true })).toBe(false);
    expect(cloudAgentAllowed({ ...base, enableTools: false })).toBe(false);
    expect(cloudAgentAllowed({ ...base, provider: false })).toBe(false);
    expect(cloudAgentAllowed({ ...base, text: 'token=ghp_abcdefghijklmnopqrstuvwxyz' })).toBe(false);
  });
});

describe('cross-platform actions for the agent', () => {
  it('open_app works on macOS too', () => {
    expect(builtinAppTarget('darwin', 'notepad')).toEqual({ command: '/usr/bin/open', args: ['-a', 'TextEdit'] });
    expect(builtinAppTarget('darwin', 'calculator')).toEqual({ command: '/usr/bin/open', args: ['-a', 'Calculator'] });
    expect(builtinAppTarget('win32', 'calculator', 'C:\\Windows')?.command).toBe('C:\\Windows\\System32\\calc.exe');
    expect(builtinAppTarget('linux', 'notepad')).toBeUndefined();
  });
  it('Chrome on macOS when installed, else the default browser', () => {
    expect(macBrowserCommand('https://x.test/', p => p === '/Applications/Google Chrome.app', '/Users/b')).toEqual({ args: ['-a', '/Applications/Google Chrome.app', 'https://x.test/'], browser: 'chrome' });
    expect(macBrowserCommand('https://x.test/', p => p === '/Users/b/Applications/Google Chrome.app', '/Users/b').browser).toBe('chrome');
    expect(macBrowserCommand('https://x.test/', () => false, '/Users/b')).toEqual({ args: ['https://x.test/'], browser: 'default' });
  });
  it('everyday apps open without full access; others need it', () => {
    expect(commonApp('Spotify')).toBe(true);
    expect(commonApp('Spotify.app')).toBe(true);
    expect(commonApp('Microsoft Word')).toBe(true);
    expect(commonApp('Terminal')).toBe(false);
    expect(commonApp('Registry Editor')).toBe(false);
  });
  it('validates the new tool arguments', () => {
    expect(validateAction('open_installed_app', { name: 'Spotify' })).toEqual({ name: 'Spotify' });
    expect(() => validateAction('open_installed_app', { name: '/Applications/Terminal.app' })).toThrow();
    expect(() => validateAction('open_installed_app', { name: 'x', extra: 1 })).toThrow();
    expect(validateAction('open_file', { query: 'laporan' })).toEqual({ query: 'laporan' });
  });
  it('the agent prompt never asks the owner to say a command', async () => {
    const { CLOUD_AGENT_NOTE } = await import('../electron/cloud-agent');
    expect(commandDeflection(CLOUD_AGENT_NOTE)).toBe(false);
    expect(CLOUD_AGENT_NOTE).toMatch(/LANGSUNG panggil tool/);
  });
});

const sse = (delta: object, finish = 'stop') => new Response(`data: ${JSON.stringify({ choices: [{ delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
const toolCall = (name: string, args: object) => sse({ tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, 'tool_calls');
const make = (router = true) => {
  const d = mkdtempSync(join(tmpdir(), 'abud-agent-'));
  const h = new GroqHybrid(new GroqCooldown(join(d, 'groq.json')));
  h.routerCooldown = new GroqCooldown(join(d, 'router.json'));
  if (router) h.primary = () => ({ endpoint: 'http://127.0.0.1:20128/v1/chat/completions', model: 'Abud-Combo', key: 'k' });
  return h;
};
const tools = selectCloudTools('bukain spotify', toolDefinitions);
const msgs = [{ role: 'system' as const, content: 'Kamu ABUD.' }, { role: 'user' as const, content: 'bukain spotify' }];
afterEach(() => vi.unstubAllGlobals());

describe('GroqHybrid.agentStep', () => {
  it('9Router returns a real tool call with ABUD tools attached', async () => {
    const bodies: { tools?: { function: { name: string } }[] }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return toolCall('open_installed_app', { name: 'Spotify' }); }));
    const r = await make().agentStep('', msgs, tools, new AbortController().signal);
    expect(r.provider).toBe('router');
    expect(r.result?.calls[0].function.name).toBe('open_installed_app');
    expect(JSON.parse(r.result!.calls[0].function.arguments)).toEqual({ name: 'Spotify' });
    expect(bodies[0].tools?.map(t => t.function.name)).toContain('open_installed_app');
  });
  it('falls back to Groq with the same tools when 9Router is down', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(u); return u.includes('groq.com') ? toolCall('open_installed_app', { name: 'Spotify' }) : new Response('', { status: 503 }); }));
    const r = await make().agentStep('gsk-key', msgs, tools, new AbortController().signal);
    expect(r.provider).toBe('groq');
    expect(r.result?.calls).toHaveLength(1);
    expect(urls.some(u => u.includes('groq.com'))).toBe(true);
  });
  it('final text after a tool result', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sse({ content: 'Spotify sudah dibuka.' })));
    const r = await make().agentStep('', [...msgs, { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'open_installed_app', arguments: '{"name":"Spotify"}' } }] }, { role: 'tool', content: '{"ok":true}', tool_call_id: 'c1' }], tools, new AbortController().signal);
    expect(r.result?.text).toBe('Spotify sudah dibuka.');
  });
  it('says why when no provider can answer, without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    const r = await make().agentStep('', msgs, tools, new AbortController().signal);
    expect(r.result).toBeUndefined();
    expect(r.reason).toMatch(/9Router|Groq/);
  });
  it('refuses a context with a credential', async () => {
    const f = vi.fn();vi.stubGlobal('fetch', f);
    const r = await make().agentStep('gsk', [...msgs, { role: 'user', content: 'password: hunter22' }], tools, new AbortController().signal);
    expect(r.result).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
  });
});

describe('screen text for the cloud agent (P2.1)', () => {
  it('offers on-device OCR, never the screenshot vision tool', () => {
    const n = names('bud tolong baca error di layar gue dong');
    expect(n).toContain('read_screen_text');
    expect(n).not.toContain('inspect_screen');
  });
  it('small talk about the weather does not get screen tools', () => {
    expect(names('halo bud apa kabar')).not.toContain('read_screen_text');
  });
});
