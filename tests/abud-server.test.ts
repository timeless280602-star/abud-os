import { describe, expect, it, vi } from 'vitest';
import { abudServerBase, abudServerChatBase } from '../shared/abud-server';
import { AbudServerClient, AbudServerError, ServerBreaker, guardedEmbedder } from '../electron/abud-server';
import { recall, type RecallThread } from '../electron/memory/recall';
import { preferencesSchema } from '../shared/contracts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('ABUD Server address rule', () => {
  it('accepts this computer, the home network, Tailscale and https VPS', () => {
    expect(abudServerBase('http://127.0.0.1:8765/')).toEqual({ url: 'http://127.0.0.1:8765' });
    expect(abudServerBase('http://192.168.1.10:8765/v1')).toEqual({ url: 'http://192.168.1.10:8765' });
    expect(abudServerBase('http://100.101.2.3:8765')).toEqual({ url: 'http://100.101.2.3:8765' });
    expect(abudServerBase('https://abud.example.com/api')).toEqual({ url: 'https://abud.example.com/api' });
    expect(abudServerChatBase('http://127.0.0.1:8765')).toBe('http://127.0.0.1:8765/v1');
  });
  it('refuses plain http over the internet, credentials in the URL and junk', () => {
    expect(abudServerBase('http://203.0.113.5:8765')).toHaveProperty('error');
    expect(abudServerBase('https://user:pw@abud.example.com')).toHaveProperty('error');
    expect(abudServerBase('https://abud.example.com/?token=x')).toHaveProperty('error');
    expect(abudServerBase('ftp://127.0.0.1')).toHaveProperty('error');
    expect(abudServerBase('')).toHaveProperty('error');
  });
  it('is off by default', () => {
    const p = preferencesSchema.parse({});
    expect(p.abudServerEnabled).toBe(false);
    expect(p.abudServerUrl).toBe('http://127.0.0.1:8765');
  });
});

describe('AbudServerClient', () => {
  it('sends the bearer token and splits query from candidates for E5-style embeddings', async () => {
    const seen: { url: string; auth: string | null; body: any }[] = [];
    const transport = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      seen.push({ url: String(url), auth: new Headers(init?.headers).get('authorization'), body });
      return json({ data: body.input.map((_: string, i: number) => ({ index: i, embedding: [body.input_type === 'query' ? 1 : 0, i + 1] })) });
    }) as unknown as typeof fetch;
    const c = new AbudServerClient('http://127.0.0.1:8765', 'tok', transport);
    const v = await c.embedder()(['kapan rapat?', 'rapat senin', 'resep']);
    expect(v).toEqual([[1, 1], [0, 1], [0, 2]]);
    expect(seen.map(s => [s.url, s.auth, s.body.input_type])).toEqual([
      ['http://127.0.0.1:8765/v1/embeddings', 'Bearer tok', 'query'],
      ['http://127.0.0.1:8765/v1/embeddings', 'Bearer tok', 'passage'],
    ]);
  });
  it('reports a wrong token and a dead server plainly', async () => {
    const c401 = new AbudServerClient('http://x', 'bad', (async () => json({ detail: 'x' }, 401)) as unknown as typeof fetch);
    await expect(c401.status()).rejects.toThrow('Token ABUD Server salah');
    const dead = new AbudServerClient('http://x', 't', (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
    await expect(dead.search('owner:notes', 'x')).rejects.toBeInstanceOf(AbudServerError);
    expect(await dead.health()).toBe(false);
  });
  it('rejects a short embedding answer', async () => {
    const c = new AbudServerClient('http://x', 't', (async () => json({ data: [] })) as unknown as typeof fetch);
    await expect(c.embed(['a'], 'query')).rejects.toThrow('tidak lengkap');
  });
  it('health only trusts an ABUD Server', async () => {
    const other = new AbudServerClient('http://x', 't', (async () => json({ status: 'ok' })) as unknown as typeof fetch);
    const mine = new AbudServerClient('http://x', 't', (async () => json({ status: 'ok', service: 'abud-server' })) as unknown as typeof fetch);
    expect(await other.health()).toBe(false);
    expect(await mine.health()).toBe(true);
  });
});

describe('breaker and recall fallback', () => {
  it('a failing server is skipped for a minute, then tried again', async () => {
    let now = 0;
    const b = new ServerBreaker(60000, () => now);
    const inner = vi.fn(async () => { throw new Error('down'); });
    const e = guardedEmbedder(inner, b);
    await expect(e(['q'])).rejects.toThrow('down');
    await expect(e(['q'])).rejects.toThrow('dijeda');
    expect(inner).toHaveBeenCalledTimes(1);
    now = 61000;
    await expect(e(['q'])).rejects.toThrow('down');
    expect(inner).toHaveBeenCalledTimes(2);
  });
  it('recall still answers from BM25 when the server embedder fails, and uses it when it works', async () => {
    const at = (m: number) => new Date(Date.UTC(2026, 10, 1, 0, m)).toISOString();
    const threads: RecallThread[] = [
      { id: 'a', title: 'Mobil', updated: at(5), messages: [
        { role: 'user', content: 'kapan jadwal servis mobil avanza?', at: at(1) },
        { role: 'assistant', content: 'Servis mobil berikutnya tanggal 3 Maret di bengkel Sinar.', at: at(2) },
      ] },
      { id: 'b', title: 'Liburan', updated: at(9), messages: [
        { role: 'user', content: 'rencana liburan ke Bali bulan depan', at: at(6) },
        { role: 'assistant', content: 'Tiket pesawat ke Denpasar sudah dicatat.', at: at(7) },
      ] },
    ] as RecallThread[];
    const broken = guardedEmbedder(async () => { throw new Error('down'); }, new ServerBreaker());
    const lexical = await recall(threads, 'servis mobil', { topK: 1, embedder: broken });
    expect(lexical[0]?.threadId).toBe('a');
    // A paraphrase with no shared words reaches the right thread only through the embedder.
    const semantic = async (texts: string[]) => texts.map(t => (/denpasar|bali|pesawat|liburan|jalan-jalan|pulau dewata/i.test(t) ? [1, 0] : [0, 1]));
    const hits = await recall(threads, 'jalan-jalan ke pulau dewata', { topK: 1, embedder: semantic });
    expect(hits[0]?.threadId).toBe('b');
  });
});
