import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OfflineLlama, OFFLINE_MODELS, binaryName, publishedSha, serverArgs, verifyModel, OFFLINE_ALIAS } from '../electron/offline-llama';

const gguf = (mb: number) => { const b = Buffer.alloc(mb * 2 ** 20, 7); b.write('GGUF', 0, 'latin1'); return b; };
const setup = (withBinary = true) => {
  const root = mkdtempSync(join(tmpdir(), 'abud-off-'));
  const bundled = join(root, 'bundle');
  const n = binaryName();
  if (withBinary && n) { mkdirSync(join(bundled, n, '..'), { recursive: true }); writeFileSync(join(bundled, n), '#!/bin/sh\necho engine\n'); }
  return { root: join(root, 'data'), bundled };
};
const fakeFetch = (body: Buffer, sha?: string, healthy = true): typeof fetch => (async (url: string | URL) => {
  if (String(url).endsWith('/health')) return new Response(healthy ? '{"status":"ok"}' : 'x', { status: healthy ? 200 : 503 });
  return new Response(new Uint8Array(body), { status: 200, headers: { 'content-length': String(body.length), ...(sha ? { 'x-linked-etag': `"${sha}"` } : {}) } });
}) as typeof fetch;
class FakeChild extends EventEmitter { exitCode: number | null = null; stderr = new EventEmitter(); killed = false; kill() { this.killed = true; this.exitCode = 0; return true; } }

describe('RC35 AI offline (llama.cpp)', () => {
  it('knows which engine file each platform needs', () => {
    expect(binaryName('darwin', 'x64')).toBe('darwin-x64/llama-server');
    expect(binaryName('darwin', 'arm64')).toBe('darwin-arm64/llama-server');
    expect(binaryName('win32', 'x64')).toBe('win32-x64/llama-server.exe');
    expect(binaryName('win32', 'ia32')).toBeNull();
  });
  it('server stays on localhost, CPU only, with a fixed alias', () => {
    const a = serverArgs('/m.gguf', 39281, 2);
    expect(a.join(' ')).toContain('--host 127.0.0.1');
    expect(a.join(' ')).toContain('-ngl 0');
    expect(a.join(' ')).toContain('--alias ' + OFFLINE_ALIAS);
  });
  it('reads the published SHA-256 only when it is one', () => {
    const h = (v: string) => ({ get: (k: string) => (k === 'x-linked-etag' ? v : null) });
    expect(publishedSha(h('"' + 'a'.repeat(64) + '"'))).toBe('a'.repeat(64));
    expect(publishedSha(h('"abc"'))).toBeNull();
  });
  it('without the engine in this build it says so and refuses to turn on', () => {
    const { root, bundled } = setup(false);
    const o = new OfflineLlama(root, bundled);
    expect(o.status().supported).toBe(false);
    expect(o.status().reason).toMatch(/patch RC35/);
    expect(() => o.set(true)).toThrow(/Unduh/);
    expect(o.ready()).toBe(false);
  });
  it('downloads, checks the checksum and becomes ready', async () => {
    const { root, bundled } = setup();
    const body = gguf(101); const sha = createHash('sha256').update(body).digest('hex');
    const o = new OfflineLlama(root, bundled, { fetch: fakeFetch(body, sha) });
    const seen: number[] = [];
    const st = await o.download('qwen2.5-0.5b', (d) => seen.push(d));
    expect(st.installed).toEqual(['qwen2.5-0.5b']);
    expect(seen.at(-1)).toBe(body.length);
    expect(o.set(true, 'qwen2.5-0.5b').enabled).toBe(true);
    expect(o.ready()).toBe(true);
    if (process.platform !== 'win32') expect(statSync(o.modelPath('qwen2.5-0.5b')).mode & 0o077).toBe(0);
  });
  it('takes the checksum from the redirect and follows it', async () => {
    const { root, bundled } = setup();
    const body = gguf(101); const sha = createHash('sha256').update(body).digest('hex'); const urls: string[] = [];
    const f = (async (url: string) => { urls.push(String(url)); return String(url).includes('cdn') ? new Response(new Uint8Array(body), { status: 200 }) : new Response(null, { status: 302, headers: { location: 'https://cdn.example/x', 'x-linked-etag': '"' + sha + '"' } }); }) as typeof fetch;
    await new OfflineLlama(root, bundled, { fetch: f }).download('qwen2.5-0.5b');
    expect(urls).toEqual([OFFLINE_MODELS[1].url, 'https://cdn.example/x']);
    const bad = (async (url: string) => String(url).includes('cdn') ? new Response(new Uint8Array(body), { status: 200 }) : new Response(null, { status: 302, headers: { location: 'https://cdn.example/x', 'x-linked-etag': '"' + 'c'.repeat(64) + '"' } })) as typeof fetch;
    await expect(new OfflineLlama(join(root, 'b'), bundled, { fetch: bad }).download('qwen2.5-0.5b')).rejects.toThrow(/Checksum/);
  });
  it('rejects a wrong checksum, a non-GGUF file and a truncated file', async () => {
    const { root, bundled } = setup();
    await expect(new OfflineLlama(root, bundled, { fetch: fakeFetch(gguf(101), 'b'.repeat(64)) }).download('qwen2.5-0.5b')).rejects.toThrow(/Checksum/);
    const html = Buffer.alloc(101 * 2 ** 20, 60);
    await expect(new OfflineLlama(root, bundled, { fetch: fakeFetch(html) }).download('qwen2.5-0.5b')).rejects.toThrow(/GGUF/);
    await expect(new OfflineLlama(root, bundled, { fetch: fakeFetch(gguf(1)) }).download('qwen2.5-0.5b')).rejects.toThrow(/kecil/);
    expect(existsSync(join(root, OFFLINE_MODELS[1].file))).toBe(false);
    expect(existsSync(join(root, OFFLINE_MODELS[1].file + '.part'))).toBe(false);
  });
  it('starts the engine copied out of the app, waits for health, stops on idle', async () => {
    const { root, bundled } = setup();
    const body = gguf(101); const children: FakeChild[] = []; const calls: string[][] = [];
    const o = new OfflineLlama(root, bundled, { fetch: fakeFetch(body), idleMs: 30, spawnFn: ((bin: string, args: string[]) => { calls.push([bin, ...args]); const c = new FakeChild(); children.push(c); return c; }) as never });
    await o.download('qwen2.5-0.5b'); o.set(true, 'qwen2.5-0.5b');
    const eng = await o.ensure();
    expect(eng.model).toBe(OFFLINE_ALIAS);
    expect(calls[0][0]).toBe(join(root, 'bin', binaryName()!.split('/').pop()!));
    expect(readFileSync(calls[0][0], 'utf8')).toContain('engine');
    expect(calls[0]).toContain(o.modelPath('qwen2.5-0.5b'));
    await o.ensure(); expect(children).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 80));
    expect(children[0].killed).toBe(true);
    o.set(false); expect(o.ready()).toBe(false);
  });
  it('reports an engine that exits early', async () => {
    const { root, bundled } = setup();
    const o = new OfflineLlama(root, bundled, { fetch: fakeFetch(gguf(101), undefined, false), spawnFn: (() => { const c = new FakeChild(); setTimeout(() => { c.exitCode = 1; c.emit('exit', 1); }, 20); return c; }) as never });
    await o.download('qwen2.5-0.5b'); o.set(true, 'qwen2.5-0.5b');
    await expect(o.ensure()).rejects.toThrow(/berhenti|gagal/);
  });
  it('a spawn error (engine missing or blocked) is reported, not thrown at the process', async () => {
    const { root, bundled } = setup();
    const o = new OfflineLlama(root, bundled, { fetch: fakeFetch(gguf(101), undefined, false), spawnFn: (() => { const c = new FakeChild(); setTimeout(() => c.emit('error', new Error('spawn EACCES')), 10); return c; }) as never });
    await o.download('qwen2.5-0.5b'); o.set(true, 'qwen2.5-0.5b');
    await expect(o.ensure()).rejects.toThrow(/EACCES/);
    expect(o.status().running).toBe(false);
  });
  it('removing the active model turns offline AI off', async () => {
    const { root, bundled } = setup();
    const o = new OfflineLlama(root, bundled, { fetch: fakeFetch(gguf(101)) });
    await o.download('qwen2.5-0.5b'); o.set(true, 'qwen2.5-0.5b');
    const st = o.remove('qwen2.5-0.5b');
    expect(st.enabled).toBe(false); expect(st.installed).toEqual([]);
  });
});
