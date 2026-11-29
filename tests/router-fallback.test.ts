import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GroqHybrid } from '../electron/groq-hybrid';
import { GroqCooldown } from '../electron/smart-router';

const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
const dir = () => mkdtempSync(join(tmpdir(), 'abud-router-'));
const make = () => {
  const d = dir();
  const h = new GroqHybrid(new GroqCooldown(join(d, 'groq.json')));
  h.routerCooldown = new GroqCooldown(join(d, 'router.json'));
  h.primary = () => ({ endpoint: 'http://127.0.0.1:20128/v1/chat/completions', model: 'Abud-Combo', key: 'router-key' });
  return h;
};
const sys = { role: 'system', content: 'Kamu ABUD.' };
afterEach(() => vi.unstubAllGlobals());

describe('9Router first, Groq fallback', () => {
  it('answers through 9Router with the combo name and its own key, without touching Groq', async () => {
    const calls: { url: string; auth: string; body: { model: string } }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, auth: (init.headers as Record<string, string>).Authorization, body: JSON.parse(String(init.body)) }); return sse('Halo dari combo'); }));
    const h = make();
    const r = await h.attempt('groq-key', [sys, { role: 'user', content: 'halo' }], 'halo', new AbortController().signal);
    expect(r).toMatchObject({ text: 'Halo dari combo', provider: 'router' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://127.0.0.1:20128/v1/chat/completions');
    expect(calls[0].auth).toBe('Bearer router-key');
    expect(calls[0].body.model).toBe('Abud-Combo');
    expect(h.lastProvider).toBe('router');
  });
  it('falls back to Groq on 429 and keeps 9Router paused for the retry-after period', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return url.includes('groq.com') ? sse('Halo dari Groq') : new Response('', { status: 429, headers: { 'retry-after': '30' } }); }));
    const h = make();
    const r = await h.attempt('groq-key', [sys, { role: 'user', content: 'halo' }], 'halo', new AbortController().signal);
    expect(r).toMatchObject({ text: 'Halo dari Groq', provider: 'groq' });
    expect(h.routerCooldown!.cooling()).toBe(true);
    const again = await h.attempt('groq-key', [sys, { role: 'user', content: 'halo lagi' }], 'halo lagi', new AbortController().signal);
    expect(again.provider).toBe('groq');
    expect(urls.filter((u) => u.includes('20128'))).toHaveLength(1);
  });
  it('falls back to Groq when 9Router cannot be reached, and says why when there is no Groq key', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { if (url.includes('20128')) throw new TypeError('fetch failed'); return sse('Halo dari Groq'); }));
    expect(await make().attempt('groq-key', [sys, { role: 'user', content: 'halo' }], 'halo', new AbortController().signal)).toMatchObject({ provider: 'groq' });
    const none = await make().attempt('', [sys, { role: 'user', content: 'halo' }], 'halo', new AbortController().signal);
    expect(none.text).toBeUndefined();
    expect(none.reason).toMatch(/9Router tidak bisa dihubungi; API key Groq belum tersedia/);
  });
  it('research and dialogue calls also prefer 9Router', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('20128') ? sse('Ringkasan') : sse('Groq')));
    const r = await make().research('', [sys, { role: 'user', content: 'jelaskan inflasi' }], new AbortController().signal);
    expect(r.provider).toBe('router');
    expect(r.result?.text).toBe('Ringkasan');
  });
  it('without 9Router configured, only Groq is called', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return sse('Groq'); }));
    const h = make(); h.primary = () => undefined;
    expect((await h.attempt('groq-key', [sys, { role: 'user', content: 'halo' }], 'halo', new AbortController().signal)).provider).toBe('groq');
    expect(urls.every((u) => u.includes('groq.com'))).toBe(true);
  });
});
