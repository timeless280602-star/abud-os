/**
 * F18 Intelligent Event Monitoring: owner-defined watch rules evaluated against snapshots.
 *
 * Monitoring only notifies; it never acts. The first observation of a rule is a baseline and
 * raises nothing, threshold rules fire once on crossing and re-arm only after recovering, and
 * every source is local (approved folders, ABUD Home state, the PC's own RAM, ABUD's task queue).
 */
export type MonitorRule =
  | { id: string; kind: 'folder'; folder: string; ext: string[]; label: string; enabled: boolean }
  | { id: string; kind: 'device'; deviceId: string; field: 'on' | 'locked' | 'position' | 'available'; equals: boolean | 'open' | 'closed'; label: string; enabled: boolean }
  | { id: string; kind: 'power'; aboveW: number; label: string; enabled: boolean }
  | { id: string; kind: 'ram'; belowGiB: number; label: string; enabled: boolean }
  | { id: string; kind: 'task_failed'; label: string; enabled: boolean }
  | { id: string; kind: 'site'; url: string; everyMin: number; label: string; enabled: boolean };

/** One HTTP(S) check of a watched site or server (SENTINEL). */
export interface SiteProbe { ok: boolean; status?: number; ms?: number; certDays?: number; error?: string; at: number }
/** A site is reported down after this many failed checks in a row, so one dropped packet is not an alarm. */
export const SITE_DOWN_AFTER = 2;
export const CERT_WARN_DAYS = 14;

export interface MonitorSnapshot {
  files?: Record<string, { name: string; size: number }[]>; // folder → entries
  devices?: { id: string; name: string; available: boolean; state: { on?: boolean; locked?: boolean; position?: number; powerW?: number } }[];
  freeRamGiB?: number;
  tasks?: { id: string; title: string; status: string; error?: string }[];
  sites?: Record<string, SiteProbe>; // url → latest check (only sites that were due this tick)
}
export interface MonitorEvent { ruleId: string; title: string; detail: string; at: number }

type Memory = { files?: Set<string>; armed?: boolean; match?: boolean; failed?: Set<string>; fails?: number; down?: boolean; certArmed?: boolean };

export class MonitorEngine {
  private mem = new Map<string, Memory>();
  /** Returns the events for this snapshot. Sources missing from the snapshot are skipped, not treated as empty. */
  evaluate(rules: MonitorRule[], s: MonitorSnapshot, now = Date.now()): MonitorEvent[] {
    const out: MonitorEvent[] = [];
    const ev = (r: MonitorRule, title: string, detail: string) => out.push({ ruleId: r.id, title, detail, at: now });
    for (const r of rules) {
      if (!r.enabled) continue;
      const m = this.mem.get(r.id);
      if (r.kind === 'folder') {
        const list = s.files?.[r.folder];
        if (!list) continue;
        const names = list.filter((f) => !r.ext.length || r.ext.some((e) => f.name.toLowerCase().endsWith('.' + e))).map((f) => f.name);
        if (m?.files) {
          const fresh = names.filter((n) => !m.files!.has(n));
          if (fresh.length) ev(r, `File baru: ${r.label}`, fresh.slice(0, 5).join(', ') + (fresh.length > 5 ? ` dan ${fresh.length - 5} lainnya` : ''));
        }
        this.mem.set(r.id, { files: new Set(names) });
      } else if (r.kind === 'device') {
        const d = s.devices?.find((x) => x.id === r.deviceId);
        if (!d) continue;
        const value = r.field === 'available' ? d.available : r.field === 'position' ? (d.state.position === undefined ? undefined : d.state.position > 0 ? 'open' : 'closed') : d.state[r.field];
        if (value === undefined) continue;
        const match = value === r.equals;
        if (m && match && !m.match) ev(r, r.label, `${d.name}: ${describe(r.field, value)}`);
        this.mem.set(r.id, { match });
      } else if (r.kind === 'power') {
        if (!s.devices) continue;
        const total = s.devices.filter((d) => d.available && typeof d.state.powerW === 'number').reduce((a, d) => a + d.state.powerW!, 0);
        const above = total > r.aboveW;
        // Re-arm only after dropping 10% below the threshold, so a value hovering at the line is not noisy.
        const armed = m?.armed ?? !above;
        if (armed && above && m) ev(r, r.label, `Daya terukur ${Math.round(total)} W, di atas ${r.aboveW} W.`);
        this.mem.set(r.id, { armed: above ? false : total < r.aboveW * 0.9 ? true : armed });
      } else if (r.kind === 'ram') {
        if (s.freeRamGiB === undefined) continue;
        const low = s.freeRamGiB < r.belowGiB;
        const armed = m?.armed ?? !low;
        if (armed && low && m) ev(r, r.label, `RAM bebas ${s.freeRamGiB.toFixed(1)} GiB, di bawah ${r.belowGiB} GiB.`);
        this.mem.set(r.id, { armed: low ? false : s.freeRamGiB > r.belowGiB + 0.5 ? true : armed });
      } else if (r.kind === 'task_failed') {
        if (!s.tasks) continue;
        const failed = new Set(s.tasks.filter((t) => t.status === 'failed' || t.status === 'interrupted').map((t) => t.id));
        if (m?.failed) for (const t of s.tasks) if (failed.has(t.id) && !m.failed.has(t.id)) ev(r, 'Tugas gagal: ' + t.title, t.error?.slice(0, 200) || t.status);
        this.mem.set(r.id, { failed });
      } else if (r.kind === 'site') {
        const p = s.sites?.[r.url];
        if (!p) continue;
        const fails = p.ok ? 0 : (m?.fails ?? 0) + 1;
        let down = m?.down ?? false;
        if (!down && fails >= SITE_DOWN_AFTER) { down = true; ev(r, `Situs tidak bisa diakses: ${r.label}`, `${SITE_DOWN_AFTER}× gagal berturut-turut. Terakhir: ${p.error ?? 'HTTP ' + p.status}.`); }
        else if (down && p.ok) { down = false; ev(r, `Situs pulih: ${r.label}`, `HTTP ${p.status}${p.ms !== undefined ? ` dalam ${p.ms} ms` : ''}.`); }
        // Certificate expiry warns once, and again only after a renewal pushed it back above the line.
        let certArmed = m?.certArmed ?? true;
        if (p.certDays !== undefined) {
          if (certArmed && p.certDays <= CERT_WARN_DAYS) { certArmed = false; ev(r, `Sertifikat SSL hampir habis: ${r.label}`, p.certDays < 0 ? `Sudah kedaluwarsa ${-p.certDays} hari lalu.` : `Berlaku ${p.certDays} hari lagi.`); }
          else if (p.certDays > CERT_WARN_DAYS) certArmed = true;
        }
        this.mem.set(r.id, { fails, down, certArmed });
      }
    }
    return out;
  }
  forget(ruleId: string) { this.mem.delete(ruleId); }
}

function describe(field: string, v: unknown) {
  if (field === 'on') return v ? 'menyala' : 'mati';
  if (field === 'locked') return v ? 'terkunci' : 'tidak terkunci';
  if (field === 'available') return v ? 'terhubung' : 'tidak terhubung';
  return v === 'open' ? 'terbuka' : 'tertutup';
}

/** "pantau folder Downloads, kabari kalau ada file PDF baru" → a folder rule (validated by the caller). */
import { normalizeCommand } from './colloquial';
export function parseMonitorRequest(raw: string): { kind: 'site'; url: string; everyMin: number } | { kind: 'folder'; folderHint: string; ext: string[] } | { kind: 'ram'; belowGiB: number } | { kind: 'power'; aboveW: number } | { kind: 'task_failed' } | { kind: 'device'; deviceHint: string; field: 'on' | 'locked' | 'position' | 'available'; equals: boolean | 'open' | 'closed' } | undefined {
  const t = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  const site = siteRequest(raw);
  if (site) return site;
  if (!/\b(?:pantau|awasi|monitor|kabar(?:i|in)|beri ?tahu|kasih ?tau|kasih ?tahu|notif(?:ikasi)?|ingatkan|inget(?:in)?)\b/.test(t)) return undefined;
  const folder = /\bfolder\s+([^\s,.;]+(?:\s[^\s,.;]+)?)/.exec(raw);
  if (folder && /\b(?:file|berkas|dokumen|pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g|zip|mp4|mp3)\b/.test(t)) {
    const ext = [...t.matchAll(/\b(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g|zip|mp4|mp3)\b/g)].map((m) => m[1].replace('jpeg', 'jpg'));
    return { kind: 'folder', folderHint: folder[1].replace(/\s+(?:kabari|kabarin|kalau|kalo|jika|dan)$/i, ''), ext: [...new Set(ext)] };
  }
  const ram = /\bram\b.*?(?:di ?bawah|kurang dari|tinggal|sisa|below|<)\s*(\d+(?:[.,]\d+)?)\s*(?:gb|gib)?/.exec(t);
  if (ram) return { kind: 'ram', belowGiB: Number(ram[1].replace(',', '.')) };
  const power = /\b(?:daya|listrik|pemakaian|power)\b.*?(?:di ?atas|lebih dari|melebihi|lewat|tembus|above|>)\s*(\d+(?:[.,]\d+)?)\s*(kw|w|watt)?/.exec(t);
  if (power) return { kind: 'power', aboveW: Number(power[1].replace(',', '.')) * (power[2] === 'kw' ? 1000 : 1) };
  if (/\b(?:tugas|task)\b.*\b(?:gagal|error|eror)\b|\b(?:gagal|error|eror)\b.*\b(?:tugas|task)\b/.test(t)) return { kind: 'task_failed' };
  const dev = /\b(pintu|jendela|gorden|tirai|kunci|lampu|ac|tv)\s+([^\s,.;]+)?/.exec(t);
  if (dev) {
    const word = dev[1], hint = (word + ' ' + (dev[2] ?? '')).trim().replace(/\s+(?:terbuka|tertutup|menyala|mati|dibuka|terkunci|tidak|kalau|jika)$/, '');
    if (/\b(?:terbuka|dibuka|kebuka)\b/.test(t)) return word === 'kunci' || word === 'pintu' && /kunci/.test(t) ? { kind: 'device', deviceHint: hint, field: 'locked', equals: false } : { kind: 'device', deviceHint: hint, field: 'position', equals: 'open' };
    if (/\btidak terkunci\b|\bgak terkunci\b/.test(t)) return { kind: 'device', deviceHint: hint, field: 'locked', equals: false };
    if (/\b(?:menyala|nyala|hidup)\b/.test(t)) return { kind: 'device', deviceHint: hint, field: 'on', equals: true };
    if (/\b(?:offline|putus|tidak terhubung)\b/.test(t)) return { kind: 'device', deviceHint: hint, field: 'available', equals: false };
  }
  return undefined;
}

/**
 * "pantau situs tokoku.com", "awasi server https://api.x.id/health tiap 10 menit" → a site rule.
 * Only http(s), no user:password in the link, and every 1–60 minutes (default 5).
 */
export function siteRequest(raw: string): { kind: 'site'; url: string; everyMin: number } | undefined {
  if (String(raw ?? '').length > 400) return undefined;
  const t = normalizeCommand(raw);
  // "pantau tokoku.com", "monitor https://x.id" (a link or domain, no keyword) and "kabari kalau tokoku.com down".
  const bare = /^(?:pantau|awasi|monitor|cek\s+terus|jaga)\s+((?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:\/\S*)?)(.*)$/i.exec(t)
    ?? /^(?:kabari|kabarin|kasih\s+tahu|beri\s+tahu|ingatkan)\s+(?:saya\s+)?(?:kalau|jika|kapan)\s+((?:https?:\/\/)?\S+\.[a-z]{2,}\S*)\s+(?:down|mati|error|eror|tidak\s+bisa\s+(?:diakses|dibuka))(.*)$/i.exec(t);
  const m = bare ?? /^(?:(?:abud|bud)[,\s]+)?(?:tolong\s+)?(?:pantau|awasi|monitor|cek\s+terus|jaga)\s+(?:(?:situs|website|web|server|vps|domain|url|link|halaman)\s+)+(\S+)(.*)$/i.exec(t);
  if (!m) return undefined;
  const url = normalizeSiteUrl(m[1].replace(/[,.;]+$/, ''));
  if (!url) return undefined;
  const every = /\b(?:tiap|setiap|per)\s+(\d{1,3})\s*(?:menit|mnt|min)/i.exec(m[2]);
  const everyMin = every ? Math.min(60, Math.max(1, Number(every[1]))) : 5;
  return { kind: 'site', url, everyMin };
}

export function normalizeSiteUrl(raw: string): string | undefined {
  const s = String(raw ?? '').trim();
  if (!s || s.length > 300 || /[\s<>"'`\u0000-\u001f\u007f]/.test(s)) return undefined;
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s); } catch { return undefined; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
  if (u.username || u.password || !u.hostname || !/^[a-z0-9.-]+$|^\[[0-9a-f:.]+\]$/i.test(u.hostname)) return undefined;
  if (!u.hostname.includes('.') && u.hostname !== 'localhost' && !u.hostname.startsWith('[')) return undefined;
  u.hash = '';
  return u.toString();
}
