import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { TLSSocket } from 'node:tls';
import type { MonitorRule, SiteProbe } from '../shared/monitor';

/**
 * SENTINEL (roadmap P3): checks an owner-chosen website or server over HTTP(S). It reads the status code,
 * the time to the first response byte, and the TLS certificate's expiry, then closes the connection without
 * downloading the page. It only reads; it never logs in, posts, or follows redirects to another host.
 * An invalid certificate counts as a failure (that is what a visitor would see).
 */
export function probeSite(url: string, opts: { timeoutMs?: number; signal?: AbortSignal; now?: () => number } = {}): Promise<SiteProbe> {
  const now = opts.now ?? Date.now, start = now(), timeoutMs = opts.timeoutMs ?? 10000;
  return new Promise((resolve) => {
    let done = false;
    const finish = (p: Omit<SiteProbe, 'at'>) => { if (done) return; done = true; clearTimeout(timer); opts.signal?.removeEventListener('abort', onAbort); req.destroy(); resolve({ ...p, at: now() }); };
    const u = new URL(url);
    const make = u.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = make(u, { method: 'GET', headers: { 'user-agent': 'ABUD-Sentinel/1.0', accept: '*/*' } }, (res) => {
      const ms = now() - start, status = res.statusCode ?? 0;
      let certDays: number | undefined;
      const sock = res.socket as TLSSocket;
      if (typeof sock?.getPeerCertificate === 'function') { const c = sock.getPeerCertificate(); if (c?.valid_to) { const end = Date.parse(c.valid_to); if (Number.isFinite(end)) certDays = Math.floor((end - Date.now()) / 86400000); } }
      res.resume();
      // 2xx/3xx is up (a redirect means the server answered); 4xx/5xx is a failure the owner should hear about.
      finish({ ok: status >= 200 && status < 400, status, ms, ...(certDays !== undefined ? { certDays } : {}), ...(status >= 400 ? { error: 'HTTP ' + status } : {}) });
    });
    const timer = setTimeout(() => finish({ ok: false, error: `tidak menjawab dalam ${Math.round(timeoutMs / 1000)} detik` }), timeoutMs);
    const onAbort = () => finish({ ok: false, error: 'dibatalkan' });
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    req.on('error', (e: NodeJS.ErrnoException) => finish({ ok: false, error: friendly(e) }));
    req.end();
  });
}

function friendly(e: NodeJS.ErrnoException): string {
  const c = e.code ?? '';
  if (c === 'ENOTFOUND' || c === 'EAI_AGAIN') return 'nama domain tidak ditemukan (DNS)';
  if (c === 'ECONNREFUSED') return 'koneksi ditolak (server mati atau port tertutup)';
  if (c === 'ECONNRESET') return 'koneksi diputus server';
  if (c === 'ETIMEDOUT') return 'koneksi habis waktu';
  if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(c + ' ' + e.message)) return 'sertifikat SSL tidak valid: ' + (c || e.message).slice(0, 80);
  return (c || e.message || 'gagal').slice(0, 120);
}

/** Sites due for a check now; each rule has its own interval. */
export function dueSites(rules: MonitorRule[], last: ReadonlyMap<string, number>, now: number): string[] {
  const out = new Map<string, number>();
  for (const r of rules) if (r.enabled && r.kind === 'site') { const every = Math.max(1, r.everyMin) * 60000; out.set(r.url, Math.min(out.get(r.url) ?? Infinity, every)); }
  return [...out].filter(([url, every]) => now - (last.get(url) ?? -Infinity) >= every - 1000).map(([url]) => url);
}

export function describeProbe(label: string, p: SiteProbe | undefined): string {
  if (!p) return `- ${label}: belum dicek`;
  const cert = p.certDays === undefined ? '' : p.certDays < 0 ? ` · SSL kedaluwarsa` : ` · SSL ${p.certDays} hari lagi`;
  return `- ${label}: ${p.ok ? `✓ HTTP ${p.status} · ${p.ms} ms` : `✗ ${p.error ?? 'HTTP ' + p.status}`}${cert} · dicek ${new Date(p.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
}
