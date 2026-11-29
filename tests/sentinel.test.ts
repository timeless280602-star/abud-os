import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { MonitorEngine, normalizeSiteUrl, parseMonitorRequest, siteRequest, type MonitorRule } from '../shared/monitor';
import { describeProbe, dueSites, probeSite } from '../electron/sentinel';

const rule: MonitorRule = { id: 's1', kind: 'site', url: 'https://tokoku.com/', everyMin: 5, label: 'tokoku.com', enabled: true };
const up = (extra = {}) => ({ ok: true, status: 200, ms: 80, at: 1, ...extra });
const down = { ok: false, error: 'koneksi ditolak', at: 1 };

describe('siteRequest', () => {
  it('reads site and server watch requests', () => {
    expect(siteRequest('pantau situs tokoku.com')).toEqual({ kind: 'site', url: 'https://tokoku.com/', everyMin: 5 });
    expect(siteRequest('Bud, awasi server https://api.contoh.id/health tiap 10 menit')).toEqual({ kind: 'site', url: 'https://api.contoh.id/health', everyMin: 10 });
    expect(siteRequest('monitor website http://192.168.1.5:8080 setiap 200 menit')).toEqual({ kind: 'site', url: 'http://192.168.1.5:8080/', everyMin: 60 });
    expect(parseMonitorRequest('pantau situs tokoku.com')).toMatchObject({ kind: 'site' });
    expect(parseMonitorRequest('pantau folder Downloads, kabari kalau ada file PDF baru')).toMatchObject({ kind: 'folder' });
  });
  it('refuses other schemes, credentials and junk', () => {
    expect(normalizeSiteUrl('file:///etc/passwd')).toBeUndefined();
    expect(normalizeSiteUrl('ftp://x.com')).toBeUndefined();
    expect(normalizeSiteUrl('https://user:pw@x.com')).toBeUndefined();
    expect(normalizeSiteUrl('javascript:alert(1)')).toBeUndefined();
    expect(normalizeSiteUrl('halo')).toBeUndefined();
    expect(normalizeSiteUrl('http://localhost:3000/#a')).toBe('http://localhost:3000/');
    expect(siteRequest('pantau situs')).toBeUndefined();
    expect(siteRequest('apa itu situs web?')).toBeUndefined();
  });
});

describe('MonitorEngine site rules', () => {
  it('reports down only after two failed checks, then recovery once', () => {
    const e = new MonitorEngine();
    expect(e.evaluate([rule], { sites: { [rule.url]: up() } })).toEqual([]);
    expect(e.evaluate([rule], { sites: { [rule.url]: down } })).toEqual([]);
    const d = e.evaluate([rule], { sites: { [rule.url]: down } });
    expect(d.map((x) => x.title)).toEqual(['Situs tidak bisa diakses: tokoku.com']);
    expect(d[0].detail).toMatch(/koneksi ditolak/);
    expect(e.evaluate([rule], { sites: { [rule.url]: down } })).toEqual([]);
    expect(e.evaluate([rule], { sites: { [rule.url]: up() } }).map((x) => x.title)).toEqual(['Situs pulih: tokoku.com']);
    expect(e.evaluate([rule], { sites: { [rule.url]: up() } })).toEqual([]);
  });
  it('a site missing from the snapshot (not due) changes nothing', () => {
    const e = new MonitorEngine();
    e.evaluate([rule], { sites: { [rule.url]: down } });
    expect(e.evaluate([rule], {})).toEqual([]);
    expect(e.evaluate([rule], { sites: { [rule.url]: down } })).toHaveLength(1);
  });
  it('warns once about an expiring certificate and re-arms after renewal', () => {
    const e = new MonitorEngine();
    expect(e.evaluate([rule], { sites: { [rule.url]: up({ certDays: 10 }) } }).map((x) => x.detail)).toEqual(['Berlaku 10 hari lagi.']);
    expect(e.evaluate([rule], { sites: { [rule.url]: up({ certDays: 9 }) } })).toEqual([]);
    expect(e.evaluate([rule], { sites: { [rule.url]: up({ certDays: 90 }) } })).toEqual([]);
    expect(e.evaluate([rule], { sites: { [rule.url]: up({ certDays: -1 }) } }).map((x) => x.detail)).toEqual(['Sudah kedaluwarsa 1 hari lalu.']);
  });
});

describe('dueSites and describeProbe', () => {
  it('follows each rule interval and skips paused rules', () => {
    const rules: MonitorRule[] = [rule, { ...rule, id: 's2', url: 'https://b.id/', everyMin: 1 }, { ...rule, id: 's3', url: 'https://c.id/', enabled: false }];
    expect(dueSites(rules, new Map(), 0)).toEqual(['https://tokoku.com/', 'https://b.id/']);
    const last = new Map([['https://tokoku.com/', 0], ['https://b.id/', 0]]);
    expect(dueSites(rules, last, 60000)).toEqual(['https://b.id/']);
    expect(dueSites(rules, last, 300000)).toEqual(['https://tokoku.com/', 'https://b.id/']);
  });
  it('describes a probe in one line', () => {
    expect(describeProbe('x', undefined)).toBe('- x: belum dicek');
    expect(describeProbe('x', { ok: true, status: 200, ms: 45, certDays: 30, at: Date.now() })).toMatch(/✓ HTTP 200 · 45 ms · SSL 30 hari lagi/);
    expect(describeProbe('x', { ok: false, error: 'HTTP 503', at: Date.now() })).toMatch(/✗ HTTP 503/);
  });
});

describe('probeSite against a local server', () => {
  let server: Server, base = '';
  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/slow') return void setTimeout(() => res.end('late'), 2000);
      if (req.url === '/down') { res.writeHead(503); return void res.end('no'); }
      if (req.url === '/move') { res.writeHead(302, { location: 'https://elsewhere.example/' }); return void res.end(); }
      res.end('ok'.repeat(100000));
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(() => { server.closeAllConnections?.(); server.close(); });
  it('reads status and time, treats 5xx as failure and a redirect as up without following it', async () => {
    const ok = await probeSite(base + '/');
    expect(ok).toMatchObject({ ok: true, status: 200 }); expect(ok.ms).toBeGreaterThanOrEqual(0); expect(ok.certDays).toBeUndefined();
    expect(await probeSite(base + '/down')).toMatchObject({ ok: false, status: 503, error: 'HTTP 503' });
    expect(await probeSite(base + '/move')).toMatchObject({ ok: true, status: 302 });
  });
  it('times out, handles refused connections and aborts', async () => {
    expect(await probeSite(base + '/slow', { timeoutMs: 200 })).toMatchObject({ ok: false, error: /tidak menjawab/ });
    expect(await probeSite('http://127.0.0.1:9/')).toMatchObject({ ok: false, error: /ditolak/ });
    const c = new AbortController(); const p = probeSite(base + '/slow', { signal: c.signal }); c.abort();
    expect(await p).toMatchObject({ ok: false, error: 'dibatalkan' });
  });
});
