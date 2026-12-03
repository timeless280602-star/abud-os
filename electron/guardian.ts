import { appendFileSync, existsSync, readFileSync, renameSync, statSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { sensitiveClipboard } from './clipboard-intelligence';

/**
 * GUARDIAN (roadmap P2.0): every tool the AI calls has an access level, the owner chooses up to which
 * level ABUD may act without asking, every action lands in a tamper-evident Black Box, and a Shadow
 * Run shows what would happen without doing it. Existing per-tool confirmations stay as they are.
 *
 * 0 read only · 1 creates something local and reversible · 2 opens/launches or reads the web ·
 * 3 acts inside other apps, types, schedules, or changes accounts · 4 sends, deletes, pays (never automatic).
 */
export type Level = 0 | 1 | 2 | 3 | 4;
const LEVELS: Record<string, Level> = {
  current_time: 0, system_info: 0, list_reminders: 0, search_notes: 0, read_note: 0, calendar_upcoming: 0, skill_catalog: 0, skill_list: 0,
  window_list: 0, window_find: 0, window_inspect: 0, document_read: 0, analyze_dataset: 0, analyze_numbers: 0, recall_history: 0,
  create_note: 1, set_timer: 1, set_reminder: 1, document_create: 1, capture_screenshot: 1, upscale_image: 1, transcribe_file: 1, inspect_screen: 1, read_screen_text: 1,
  open_app: 2, open_installed_app: 2, open_file: 2, open_url: 2, open_folder: 2, open_chrome: 2, search_web: 2, web_research: 2, current_weather: 2,
  app_list_running: 0, app_close: 3, mouse_click: 3, terminal_run: 4,
  type_text: 3, window_focus: 3, window_click: 3, skill_run: 3, create_routine: 3, calendar_create: 3,
};
export const LEVEL_LABEL: Record<Level, string> = { 0: 'baca saja', 1: 'buat lokal', 2: 'buka & web', 3: 'aksi di aplikasi lain', 4: 'kirim / hapus / bayar' };
/** Unknown tools count as the highest level, so a new tool is never silently trusted. */
export function toolLevel(name: string, args?: Record<string, unknown>): Level {
  const base = LEVELS[name] ?? 4;
  if (name === 'app_close' && (args as { force?: unknown } | undefined)?.force === true) return 4;
  if (name === 'skill_run') {
    const a = JSON.stringify(args ?? {}).toLowerCase();
    if (/(?:^|[^a-z])(?:delete|remove|rm|unlink|hapus|send|kirim|submit|purchase|buy|pay|bayar|move|write|overwrite|rename)(?:[^a-z]|$)/.test(a)) return 4;
  }
  return base;
}
/** Needs the owner's approval for this turn: above the chosen automatic level (level 4 always asks). */
export function needsApproval(level: Level, autoLevel: number): boolean { return level === 4 || level > Math.max(0, Math.min(3, autoLevel)); }
/** Shadow Run touches nothing: only level 0 (read-only) tools really run. */
export function shadowAllows(level: Level): boolean { return level === 0; }

/** "simulasikan …" / "shadow run …" / "coba dulu tanpa dijalankan: …" → the request to simulate. */
export function shadowCommand(raw: string): string | undefined {
  const t = String(raw ?? '').trim();
  const m = /^(?:(?:abud|bud)[,\s]+)?(?:(?:shadow\s*run|simulasi(?:kan|in)|dry\s*run|coba\s+dulu\s+tanpa\s+(?:dijalankan|eksekusi))\s*[:\-]?\s+|(?:simulasi|uji\s+coba)\s*:\s*)(.{3,500})$/i.exec(t);
  return m ? m[1].trim() : undefined;
}
export function blackBoxCommand(raw: string): boolean {
  return /^(?:(?:abud|bud)[,\s]+)?(?:(?:lihat|buka|tampilkan|cek)\s+)?(?:black\s*box|kotak hitam|riwayat tindakan|log tindakan|apa aja yang (?:udah|sudah) (?:kamu|lu|lo) (?:lakukan|jalankan))(?:\s+(?:abud|hari ini))?[?.!]*$/i.test(String(raw ?? '').trim());
}

export interface BoxEntry { at: string; chatId: string; tool: string; level: Level; args: string; outcome: string; via: string; approved?: boolean; shadow?: boolean; prev: string; hash: string }
const redactArgs = (args: unknown) => {
  const s = JSON.stringify(args ?? {});
  if (sensitiveClipboard(s)) return '[disamarkan: mirip kredensial]';
  return s.length > 300 ? s.slice(0, 300) + '…' : s;
};
const digest = (prev: string, body: Omit<BoxEntry, 'hash'>) => createHash('sha256').update(prev + '\n' + JSON.stringify(body)).digest('hex');

const lastHash = (file: string): string | undefined => {
  try { const lines = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean); return lines.length ? (JSON.parse(lines.at(-1)!) as BoxEntry).hash ?? '' : undefined; } catch { return undefined; }
};
/**
 * Append-only, hash-chained action log. SEC-06 retention: rotates at `maxBytes` (default 5 MB) and keeps
 * `keep` archives (.1 newest … .N oldest; the oldest falls off). A new file continues the chain from the
 * archive's last hash, so `verify()` on the current file still proves nothing was edited in between.
 */
export class BlackBox {
  private last?: string;
  constructor(private file: string, private clock = () => new Date(), private maxBytes = 5 * 1024 * 1024, private keep = 3) {}
  private tail(): string {
    if (this.last !== undefined) return this.last;
    this.last = lastHash(this.file) ?? lastHash(this.file + '.1') ?? '';
    return this.last;
  }
  private rotate() {
    if (!existsSync(this.file) || statSync(this.file).size <= this.maxBytes) return;
    this.tail();
    for (let i = this.keep - 1; i >= 1; i--) if (existsSync(`${this.file}.${i}`)) renameSync(`${this.file}.${i}`, `${this.file}.${i + 1}`);
    renameSync(this.file, this.file + '.1');
  }
  /** Current file plus archives, newest first, for the retention note in Settings. */
  files(): { name: string; bytes: number }[] {
    return [this.file, ...Array.from({ length: this.keep }, (_, i) => `${this.file}.${i + 1}`)].filter((f) => existsSync(f)).map((f) => ({ name: f.split(/[\\/]/).pop()!, bytes: statSync(f).size }));
  }
  record(e: { chatId: string; tool: string; level: Level; args: unknown; outcome: string; via: string; approved?: boolean; shadow?: boolean }): BoxEntry {
    mkdirSync(dirname(this.file), { recursive: true });
    try { this.rotate(); } catch { /* rotation is best effort */ }
    const body = { at: this.clock().toISOString(), chatId: e.chatId, tool: e.tool.slice(0, 60), level: e.level, args: redactArgs(e.args), outcome: e.outcome.slice(0, 40), via: e.via.slice(0, 60), ...(e.approved !== undefined ? { approved: e.approved } : {}), ...(e.shadow ? { shadow: true } : {}), prev: this.tail() };
    const entry: BoxEntry = { ...body, hash: digest(body.prev, body) };
    appendFileSync(this.file, JSON.stringify(entry) + '\n', { mode: 0o600 });
    this.last = entry.hash; return entry;
  }
  entries(limit = 50): BoxEntry[] {
    try { return readFileSync(this.file, 'utf8').trim().split('\n').filter(Boolean).slice(-limit).map(l => JSON.parse(l) as BoxEntry); } catch { return []; }
  }
  /** Every entry's hash matches its content and the previous hash: nothing edited or removed in between. */
  verify(): { ok: boolean; count: number; brokenAt?: number } {
    let lines: string[]; try { lines = readFileSync(this.file, 'utf8').trim().split('\n').filter(Boolean); } catch { return { ok: true, count: 0 }; }
    let prev: string | undefined;
    for (let i = 0; i < lines.length; i++) {
      let e: BoxEntry; try { e = JSON.parse(lines[i]); } catch { return { ok: false, count: lines.length, brokenAt: i }; }
      const { hash, ...body } = e;
      if ((prev !== undefined && e.prev !== prev) || digest(e.prev, body) !== hash) return { ok: false, count: lines.length, brokenAt: i };
      prev = hash;
    }
    return { ok: true, count: lines.length };
  }
}

export function blackBoxReport(box: BlackBox, limit = 15): string {
  const items = box.entries(limit), check = box.verify();
  if (!items.length) return 'Black Box masih kosong: belum ada tindakan AI yang tercatat.';
  const line = (e: BoxEntry) => `- ${new Date(e.at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })} · ${e.tool} (level ${e.level}) · ${e.shadow ? 'simulasi' : e.outcome}${e.approved === true ? ' · disetujui' : e.approved === false ? ' · ditolak' : ''} · ${e.via}`;
  return `Black Box, ${items.length} tindakan terakhir:\n${items.map(line).join('\n')}\n\n${check.ok ? `Rantai hash utuh (${check.count} catatan): tidak ada yang diubah atau dihapus.` : `Peringatan: rantai hash putus di catatan ke-${(check.brokenAt ?? 0) + 1}. File log mungkin diubah di luar ABUD.`}`;
}

export type BoxFilter = 'semua' | 'disetujui' | 'ditolak' | 'simulasi' | 'gagal';
export interface BoxView {
  entries: Omit<BoxEntry, 'prev' | 'hash'>[];
  check: { ok: boolean; count: number; brokenAt?: number };
  stats: { total: number; approved: number; refused: number; shadow: number; failed: number; byLevel: Record<Level, number> };
}
const matches = (e: BoxEntry, f: BoxFilter) =>
  f === 'semua' || (f === 'disetujui' && e.approved === true) || (f === 'ditolak' && e.approved === false) || (f === 'simulasi' && !!e.shadow) || (f === 'gagal' && !e.shadow && e.outcome === 'failed' && e.approved !== false);
/**
 * Approval Center UI (roadmap P4): the Black Box as a filterable list, newest first, with counts and
 * the hash-chain check. Counts cover the last `scan` entries, so a huge log stays cheap to show.
 */
export function blackBoxView(box: BlackBox, opts: { limit?: number; filter?: BoxFilter; level?: Level; scan?: number } = {}): BoxView {
  const all = box.entries(opts.scan ?? 500);
  const byLevel: Record<Level, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  const stats = { total: all.length, approved: 0, refused: 0, shadow: 0, failed: 0, byLevel };
  for (const e of all) {
    byLevel[e.level] = (byLevel[e.level] ?? 0) + 1;
    if (e.approved === true) stats.approved++; if (e.approved === false) stats.refused++;
    if (e.shadow) stats.shadow++; else if (e.outcome === 'failed' && e.approved !== false) stats.failed++;
  }
  const f = opts.filter ?? 'semua', limit = Math.max(1, Math.min(200, opts.limit ?? 50));
  const entries = all.filter((e) => matches(e, f) && (opts.level === undefined || e.level === opts.level)).reverse().slice(0, limit).map(({ prev: _p, hash: _h, ...rest }) => rest);
  return { entries, check: box.verify(), stats };
}
