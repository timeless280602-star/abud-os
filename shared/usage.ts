/**
 * F25 Intelligent Cost Optimizer: a local ledger of every model call (Groq cloud or local Ollama),
 * summarised into a usage report with plain suggestions. ABUD only uses the Groq Free tier and
 * local models, so the money cost is Rp0; the report tracks tokens, time and free-tier headroom
 * instead of inventing prices. Counts come from the provider when it reports them; otherwise they
 * are estimated from text length and marked as estimates.
 */
export type UsageProvider = 'groq' | 'ollama' | 'jan' | 'router';
export interface UsageEntry { at: number; provider: UsageProvider; model: string; input: number; output: number; cached?: number; ms: number; estimated?: boolean; truncated?: boolean }
export interface UsageTotals { calls: number; input: number; output: number; cached: number; ms: number; estimatedCalls: number; truncated: number }
export interface QuotaView { tokensRemaining?: number; requestsRemaining?: number; resetsInMs?: number }
export interface UsageReport {
  today: UsageTotals; week: UsageTotals;
  byProvider: Record<UsageProvider, UsageTotals>;
  byModel: { model: string; provider: UsageProvider; totals: UsageTotals }[];
  cloudShare: number; // 0..1 of this week's calls that went to Groq
  costRupiah: 0;
  quota?: QuotaView;
  tips: string[];
}

const DAY = 86_400_000;
export const MAX_ENTRIES = 3000;
const empty = (): UsageTotals => ({ calls: 0, input: 0, output: 0, cached: 0, ms: 0, estimatedCalls: 0, truncated: 0 });
const add = (t: UsageTotals, e: UsageEntry) => {
  t.calls++; t.input += e.input; t.output += e.output; t.cached += e.cached ?? 0; t.ms += e.ms;
  if (e.estimated) t.estimatedCalls++;
  if (e.truncated) t.truncated++;
};
/** Rough token estimate for providers that do not report usage (about 4 characters per token). */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

const finite = (n: unknown, max = 10_000_000) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max;
/** Keeps only well-formed entries from the last 30 days, newest last, bounded. */
export function sanitize(entries: unknown, now = Date.now()): UsageEntry[] {
  if (!Array.isArray(entries)) return [];
  const out: UsageEntry[] = [];
  for (const raw of entries) {
    const e = raw as Partial<UsageEntry>;
    if (!e || !finite(e.at, 1e14) || now - (e.at as number) > 30 * DAY || !['groq', 'ollama', 'jan', 'router'].includes(e.provider as string)) continue;
    if (typeof e.model !== 'string' || !finite(e.input) || !finite(e.output) || !finite(e.ms, 3_600_000)) continue;
    out.push({ at: e.at as number, provider: e.provider as UsageProvider, model: e.model.slice(0, 80), input: e.input as number, output: e.output as number, ms: e.ms as number,
      ...(finite(e.cached) ? { cached: e.cached } : {}), ...(e.estimated ? { estimated: true } : {}), ...(e.truncated ? { truncated: true } : {}) });
  }
  return out.sort((a, b) => a.at - b.at).slice(-MAX_ENTRIES);
}

function startOfDay(now: number) { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); }

export function summarize(entries: UsageEntry[], now = Date.now(), quota?: QuotaView, localAvailable = false): UsageReport {
  const today = empty(), week = empty();
  const byProvider: Record<UsageProvider, UsageTotals> = { groq: empty(), ollama: empty(), jan: empty(), router: empty() };
  const models = new Map<string, { model: string; provider: UsageProvider; totals: UsageTotals }>();
  const dayStart = startOfDay(now);
  for (const e of entries) {
    if (e.at > now) continue;
    if (e.at >= dayStart) add(today, e);
    if (now - e.at > 7 * DAY) continue;
    add(week, e); add(byProvider[e.provider], e);
    const k = e.provider + ':' + e.model;
    const m = models.get(k) ?? { model: e.model, provider: e.provider, totals: empty() };
    add(m.totals, e); models.set(k, m);
  }
  const cloudShare = week.calls ? (byProvider.groq.calls + byProvider.router.calls) / week.calls : 0;
  const tips: string[] = [];
  const g = byProvider.groq;
  if (quota?.tokensRemaining !== undefined && quota.tokensRemaining < 2000) tips.push('Sisa token Groq Free menit ini tinggal sedikit. Permintaan berikutnya bisa dialihkan ke model lokal sampai kuota pulih.');
  if (g.calls >= 10 && g.input > 0 && g.cached / g.input < 0.2) tips.push('Sedikit sekali token Groq yang memakai cache. Percakapan panjang yang dilanjutkan di chat yang sama lebih hemat daripada membuka chat baru untuk topik yang sama.');
  if (week.calls >= 10 && week.truncated / week.calls > 0.1) tips.push('Lebih dari 10% jawaban terpotong karena batas panjang. Minta jawaban "singkat" atau pecah permintaan besar menjadi beberapa langkah.');
  if (cloudShare > 0.9 && week.calls >= 20 && localAvailable) tips.push('Hampir semua permintaan pakai Groq. Untuk pekerjaan file atau perintah PC, model lokal sudah cukup dan tidak memakai kuota.');
  if (byProvider.ollama.calls >= 5 && byProvider.ollama.ms / byProvider.ollama.calls > 30_000) tips.push('Model lokal rata-rata butuh lebih dari 30 detik per jawaban. Model yang lebih kecil, atau Groq untuk percakapan biasa, akan terasa lebih cepat.');
  if (week.estimatedCalls > 0) tips.push(`${week.estimatedCalls} panggilan tidak melaporkan jumlah token, jadi angkanya perkiraan dari panjang teks.`);
  return {
    today, week, byProvider,
    byModel: [...models.values()].sort((a, b) => b.totals.input + b.totals.output - (a.totals.input + a.totals.output)).slice(0, 8),
    cloudShare, costRupiah: 0, ...(quota ? { quota } : {}), tips,
  };
}

const n = (x: number) => x.toLocaleString('id-ID');
const dur = (ms: number) => ms < 1000 ? ms + ' ms' : (ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' detik';
/** Plain Indonesian text for the chat command. */
export function formatReport(r: UsageReport): string {
  const line = (label: string, t: UsageTotals) => `${label}: ${n(t.calls)} panggilan, ${n(t.input)} token masuk, ${n(t.output)} token keluar${t.cached ? `, ${n(t.cached)} dari cache` : ''}, total waktu ${dur(t.ms)}.`;
  const parts = ['Pemakaian AI', '', line('Hari ini', r.today), line('7 hari terakhir', r.week),
    `Groq: ${n(r.byProvider.groq.calls)} panggilan.${r.byProvider.router?.calls ? ` 9Router: ${n(r.byProvider.router.calls)} panggilan.` : ''} Lokal: ${n(r.byProvider.ollama.calls + r.byProvider.jan.calls)} panggilan. Porsi cloud ${Math.round(r.cloudShare * 100)}%.`,
    'Biaya: Rp0 dari ABUD. ABUD memakai Groq Free tier, 9Router milikmu (jika diatur), dan model lokal, tanpa top-up.'];
  if (r.quota && (r.quota.tokensRemaining !== undefined || r.quota.requestsRemaining !== undefined))
    parts.push(`Sisa kuota Groq saat ini: ${r.quota.tokensRemaining !== undefined ? n(r.quota.tokensRemaining) + ' token' : '?'}, ${r.quota.requestsRemaining !== undefined ? n(r.quota.requestsRemaining) + ' request' : '?'}${r.quota.resetsInMs ? `, pulih dalam ${dur(r.quota.resetsInMs)}` : ''}.`);
  if (r.tips.length) parts.push('', 'Saran:', ...r.tips.map((t) => '- ' + t));
  return parts.join('\n');
}

export const usageCommand = (text: string) => /^(?:(?:hey\s+)?(?:abud|bud)[,\s]+)?(?:\/(?:biaya|pemakaian|usage)|(?:berapa |cek |lihat )?(?:pemakaian|penggunaan) (?:ai|token|kuota)(?: (?:hari ini|minggu ini))?\??|(?:cek |berapa )?sisa kuota groq\??)$/i.test(text.trim());
