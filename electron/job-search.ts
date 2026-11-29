// "Cariin lowongan data analyst di Jakarta": searches public job boards through the existing
// DuckDuckGo search (no scraping behind logins, no auto-apply) and returns a grouped, honest list.
import type { SearchResult } from './web-search';

export interface JobRequest { role: string; location?: string; extras: string[] }

const JOB_WORD = String.raw`(?:lowongan(?: kerja)?|loker|lowker|kerjaan|pekerjaan|job(?:s)?|vacanc(?:y|ies)|magang|internship|freelance)`;
const FIND = /\b(?:cari(?:in|kan)?|nyari(?:in)?|carii?|temukan|find|search|looking for|ada(?:kah)?|info)\b/;
const EXTRA: [RegExp, string][] = [
  [/\b(?:remote|wfh|work from home)\b/, 'remote'],
  [/\b(?:fresh ?grad(?:uate)?|lulusan baru|tanpa pengalaman)\b/, 'fresh graduate'],
  [/\b(?:part[ -]?time|paruh waktu)\b/, 'part time'],
  [/\b(?:magang|internship)\b/, 'magang'],
  [/\b(?:freelance|lepas)\b/, 'freelance'],
];

/** Detects a job-search request and extracts the role and location. */
export function jobCommand(raw: string): JobRequest | undefined {
  if (raw.length > 300 || /https?:\/\//i.test(raw)) return;
  // Keep only the clause that carries the job request ("…di jakarta dong, yang remote juga boleh").
  // "cari kerja sebagai …" means a job search; bare "kerja" elsewhere ("file kerja") does not.
  const lowered = raw.toLowerCase().replace(/\b(cari(?:in|kan)?|nyari(?:in)?|mencari)\s+kerja\b(?!\w)/g, '$1 lowongan');
  const clauses = lowered.split(/[,;]|\s+(?:terus|lalu|trus)\s+/);
  const main = clauses.find((c) => new RegExp(`\\b${JOB_WORD}\\b`).test(c)) ?? lowered;
  const t = main.replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const whole = raw.toLowerCase();
  if (!new RegExp(`\\b${JOB_WORD}\\b`).test(t)) return;
  if (!FIND.test(t) && !new RegExp(`^(?:(?:bud|abud) )?${JOB_WORD}\\b`).test(t)) return;
  if (/\b(?:jangan|gak usah|ga usah|nggak usah|tidak usah)\b/.test(t)) return;
  const after = new RegExp(`\\b${JOB_WORD}\\s+(?:kerja\\s+)?(?:sebagai|jadi|untuk|posisi|bidang|di bidang|buat|yang)?\\s*(.+)$`).exec(t)?.[1] ?? '';
  const [rolePart, ...loc] = after.split(/\s+(?:di|daerah|area|wilayah|sekitar|in|at)\s+/);
  const clean = (s: string) => s.replace(/\b(?:dong|ya|deh|bud|abud|yang|terbaru|sekarang|buat gw|buat gue|buat aku|untuk saya|tolong|please|juga|boleh|aja|saja|nih|sih|gak|ga|nggak|enggak|ngga|kah|gitu|ya)\b/g, ' ').replace(/\b(?:remote|wfh|work from home|fresh ?grad(?:uate)?|lulusan baru|part[ -]?time|paruh waktu|magang|internship|freelance)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const role = clean(rolePart ?? '').slice(0, 60);
  const location = clean(loc.join(' ')).slice(0, 40) || undefined;
  const extras = EXTRA.filter(([re]) => re.test(whole)).map(([, v]) => v);
  if (!role && !extras.length) return { role: '', location, extras };
  return { role: role || extras[0], location, extras };
}

/** Indonesian job boards searched with a site scope; general query first. */
// The general query already returns Jobstreet/Indeed/Jooble; these add boards it tends to miss.
// Kept short: DuckDuckGo throttles bursts (HTTP 202), so main.ts also paces the queries.
export const JOB_SITES = ['glints.com', 'kalibrr.com', 'id.linkedin.com'] as const;
export const JOB_QUERY_GAP_MS = 1500;

export function jobQueries(r: JobRequest): { query: string; scope?: string }[] {
  const base = ['lowongan', r.role, ...r.extras.filter((e) => e !== r.role), r.location].filter(Boolean).join(' ').slice(0, 140);
  return [{ query: base }, ...JOB_SITES.map((site) => ({ query: `${base} site:${site}`.slice(0, 160), scope: site }))];
}

const site = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const count = (s: string) => /(\d[\d.,]*)\s+(?:lowongan|pekerjaan|jobs?)/i.exec(s)?.[1];

/** Deduplicates, keeps at most `max` per site and formats an honest grouped report. */
export function jobReport(r: JobRequest, results: SearchResult[], failures: string[], maxPerSite = 3): { text: string; links: SearchResult[] } {
  const seen = new Set<string>(), bySite = new Map<string, SearchResult[]>();
  for (const x of results) {
    if (/\((?:closed|ditutup)\b|\bexpired\b|lowongan ditutup/i.test(x.title)) continue;
    const key = x.url.replace(/[?#].*$/, '');
    if (seen.has(key)) continue; seen.add(key);
    const s = site(x.url); if (!s) continue;
    const list = bySite.get(s) ?? []; if (list.length < maxPerSite) list.push(x); bySite.set(s, list);
  }
  const links = [...bySite.values()].flat();
  const label = [r.role, ...r.extras.filter((e) => e !== r.role)].join(', ') + (r.location ? ` di ${r.location}` : '');
  if (!links.length) return { text: `Belum ketemu lowongan ${label} dari mesin pencari${failures.length ? ' (sebagian pencarian gagal)' : ''}. Coba kata kunci lain atau lokasi yang lebih umum.`, links };
  let n = 0;
  const lines = [`Lowongan ${label} yang gue temukan (${links.length} link dari ${bySite.size} situs):`, ''];
  for (const [s, list] of bySite) {
    lines.push(s);
    for (const x of list) { n++; const c = count(x.snippet); lines.push(`${n}. ${x.title}${c ? ` — sekitar ${c} lowongan` : ''}`, `   ${x.url}`); }
    lines.push('');
  }
  lines.push('Ini hasil indeks mesin pencari (judul dan cuplikan), belum dibuka satu per satu; jumlah dan ketersediaan bisa berubah. Buka link-nya untuk melihat detail dan cara melamar. ABUD tidak melamar otomatis.');
  return { text: lines.join('\n'), links };
}
