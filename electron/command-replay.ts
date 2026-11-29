import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalizeCommand } from '../shared/colloquial';

/**
 * COMMAND REPLAY (roadmap P3, TASK FORCE module): a tool sequence that already worked once can be saved
 * under a name and run again, optionally with new values. Words from the original request that appear in
 * the tool arguments become slots ({{1}}, {{2}}, …), so "simpenin di notes: beli susu" saved as "belanja"
 * can be replayed as "jalankan perintah belanja dengan beli roti". Replays never gain authority: every
 * step goes through the same tool validation and Guardian levels as a normal turn.
 */
export interface ReplayStep { tool: string; args: Record<string, unknown> }
export interface Replay { name: string; request: string; steps: ReplayStep[]; params: string[]; createdAt: string; runs: number }
export type ReplayCommand =
  | { kind: 'save'; name: string }
  | { kind: 'list' }
  | { kind: 'delete'; name: string }
  | { kind: 'run'; name: string; values: string[] };

export const MAX_STEPS = 8, MAX_REPLAYS = 30, MAX_PARAMS = 4;
const NAME = /^[a-z0-9][a-z0-9-]{1,29}$/;
const BAD = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;
const norm = (s: string) => s.trim().toLowerCase();

export function replayName(raw: string): string | undefined {
  const n = norm(raw).replace(/\s+/g, '-');
  return NAME.test(n) ? n : undefined;
}

export function replayCommand(raw: string): ReplayCommand | undefined {
  if (String(raw ?? '').length > 600 || BAD.test(String(raw ?? ''))) return undefined;
  const t = normalizeCommand(raw);
  let m = /^(?:(?:simpan|rekam|save)\s+(?:(?:ini|itu|tadi|yang\s+tadi|langkah\s+(?:tadi|ini)|perintah\s+tadi|semua\s+(?:itu|tadi))\s+)?(?:sebagai|jadi|jadikan|as)|jadikan\s+(?:(?:ini|itu|yang\s+tadi)\s+)?)\s*(?:perintah|command|replay)\s+(.{2,40})$/i.exec(t);
  if (m) { const name = replayName(m[1]); return name ? { kind: 'save', name } : undefined; }
  if (/^(?:(?:daftar|lihat|tampilkan)\s+)?perintah\s+(?:tersimpan|rekaman)$|^(?:daftar|lihat)\s+perintah$|^\/replay(?:\s+list)?$|^perintah\s+apa\s+(?:saja\s+)?yang\s+(?:sudah\s+)?(?:di)?(?:simpan|rekam)$|^(?:ada\s+)?perintah\s+(?:apa\s+saja|tersimpan\s+apa\s+saja)$/i.test(t)) return { kind: 'list' };
  m = /^(?:hapus|delete)\s+perintah\s+(.{2,40})$|^\/replay\s+(?:hapus|delete)\s+(.{2,40})$/i.exec(t);
  if (m) { const name = replayName(m[1] ?? m[2]); return name ? { kind: 'delete', name } : undefined; }
  m = /^(?:jalankan|ulangi|putar|run)\s+(?:lagi\s+)?perintah\s+([a-z0-9-]{2,30})(?:\s+(?:dengan|pakai|untuk|with)\s+(.+))?$|^\/replay\s+([a-z0-9-]{2,30})(?:\s+(.+))?$/i.exec(t);
  if (m) {
    const name = replayName(m[1] ?? m[3]); if (!name) return undefined;
    // Values come from the owner's own words (case and slang kept), not from the normalized text.
    const fromRaw = /\s(?:dengan|pakai|pake|untuk|with)\s+(.+?)[.!?]*$/i.exec(String(raw ?? ''))?.[1] ?? (m[4] ? /^\/replay\s+\S+\s+(.+?)$/i.exec(String(raw ?? '').trim())?.[1] : undefined);
    const rest = (m[2] || m[4] ? fromRaw ?? m[2] ?? m[4] ?? '' : '').trim();
    const values = rest ? rest.split(/\s*[|;]\s*/).map((v) => v.trim()).filter(Boolean).slice(0, MAX_PARAMS) : [];
    return { kind: 'run', name, values };
  }
  return undefined;
}

/** Turns argument strings that came from the request into numbered slots. */
export function parameterize(request: string, steps: ReplayStep[]): { steps: ReplayStep[]; params: string[] } {
  const req = norm(request), params: string[] = [];
  const slot = (v: string): string => {
    const s = v.trim();
    if (s.length < 2 || s.length > 300 || !req.includes(norm(s))) return v;
    let i = params.findIndex((p) => norm(p) === norm(s));
    if (i < 0) { if (params.length >= MAX_PARAMS) return v; params.push(s); i = params.length - 1; }
    return `{{${i + 1}}}`;
  };
  const walk = (x: unknown): unknown => (typeof x === 'string' ? slot(x) : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x);
  return { steps: steps.map((s) => ({ tool: s.tool, args: walk(s.args) as Record<string, unknown> })), params };
}

/** Fills slots with new values; a missing value keeps the original one. */
export function fill(r: Pick<Replay, 'steps' | 'params'>, values: string[]): ReplayStep[] {
  if (values.length > r.params.length) throw Error(`Perintah ini hanya punya ${r.params.length} isian (${r.params.map((p, i) => `${i + 1}: "${p}"`).join(', ') || 'tidak ada'}).`);
  for (const v of values) if (v.length > 300 || BAD.test(v)) throw Error('Isian terlalu panjang atau berisi karakter kontrol.');
  const value = (i: number) => values[i] ?? r.params[i];
  const walk = (x: unknown): unknown => (typeof x === 'string' ? x.replace(/\{\{(\d)\}\}/g, (_m, n: string) => value(Number(n) - 1) ?? '') : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x);
  return r.steps.map((s) => ({ tool: s.tool, args: walk(s.args) as Record<string, unknown> }));
}

function validReplay(x: unknown, tools: ReadonlySet<string>): Replay {
  const r = x as Replay;
  if (!r || typeof r !== 'object' || !NAME.test(String(r.name)) || typeof r.request !== 'string' || r.request.length > 2000) throw Error('Rekaman perintah rusak.');
  if (!Array.isArray(r.steps) || r.steps.length < 1 || r.steps.length > MAX_STEPS) throw Error('Rekaman perintah rusak.');
  for (const s of r.steps) if (!s || !tools.has(s.tool) || !s.args || typeof s.args !== 'object' || Array.isArray(s.args) || JSON.stringify(s.args).length > 4000) throw Error('Rekaman perintah berisi tool yang tidak dikenal.');
  if (!Array.isArray(r.params) || r.params.length > MAX_PARAMS || r.params.some((p) => typeof p !== 'string')) throw Error('Rekaman perintah rusak.');
  return { name: r.name, request: r.request, steps: r.steps.map((s) => ({ tool: s.tool, args: s.args })), params: r.params, createdAt: String(r.createdAt ?? ''), runs: Number.isInteger(r.runs) ? r.runs : 0 };
}

export class ReplayStore {
  constructor(private file: string, private tools: ReadonlySet<string>, private clock = () => new Date()) {}
  list(): Replay[] {
    if (!existsSync(this.file)) return [];
    const raw = JSON.parse(readFileSync(this.file, 'utf8'));
    if (!Array.isArray(raw)) throw Error('Rekaman perintah rusak.');
    return raw.map((x) => validReplay(x, this.tools));
  }
  get(name: string): Replay | undefined { return this.list().find((r) => r.name === name); }
  save(name: string, request: string, steps: ReplayStep[]): Replay {
    if (!NAME.test(name)) throw Error('Nama perintah 2–30 huruf kecil, angka atau tanda minus.');
    const usable = steps.filter((s) => this.tools.has(s.tool)).slice(0, MAX_STEPS + 1);
    if (!usable.length) throw Error('Belum ada tindakan berhasil yang bisa disimpan. Minta ABUD melakukan sesuatu dulu, lalu "simpan sebagai perintah <nama>".');
    if (usable.length > MAX_STEPS) throw Error(`Maksimal ${MAX_STEPS} langkah per perintah.`);
    const p = parameterize(request, usable);
    const r = validReplay({ name, request: request.slice(0, 2000), steps: p.steps, params: p.params, createdAt: this.clock().toISOString(), runs: 0 }, this.tools);
    const all = this.list().filter((x) => x.name !== name);
    if (all.length >= MAX_REPLAYS) throw Error(`Sudah ada ${MAX_REPLAYS} perintah tersimpan. Hapus satu dulu.`);
    this.write([...all, r]);
    return r;
  }
  remove(name: string): boolean { const all = this.list(); const rest = all.filter((r) => r.name !== name); if (rest.length === all.length) return false; this.write(rest); return true; }
  markRun(name: string) { const all = this.list(); const r = all.find((x) => x.name === name); if (r) { r.runs++; this.write(all); } }
  private write(all: Replay[]) {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

export function describeReplay(r: Replay): string {
  const slots = r.params.length ? ` · isian: ${r.params.map((p, i) => `${i + 1}="${p}"`).join(', ')}` : '';
  return `- ${r.name}: ${r.steps.map((s) => s.tool).join(' → ')}${slots}${r.runs ? ` · dipakai ${r.runs}×` : ''}`;
}
