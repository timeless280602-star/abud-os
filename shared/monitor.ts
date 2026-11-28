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
  | { id: string; kind: 'task_failed'; label: string; enabled: boolean };

export interface MonitorSnapshot {
  files?: Record<string, { name: string; size: number }[]>; // folder → entries
  devices?: { id: string; name: string; available: boolean; state: { on?: boolean; locked?: boolean; position?: number; powerW?: number } }[];
  freeRamGiB?: number;
  tasks?: { id: string; title: string; status: string; error?: string }[];
}
export interface MonitorEvent { ruleId: string; title: string; detail: string; at: number }

type Memory = { files?: Set<string>; armed?: boolean; match?: boolean; failed?: Set<string> };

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
export function parseMonitorRequest(raw: string): { kind: 'folder'; folderHint: string; ext: string[] } | { kind: 'ram'; belowGiB: number } | { kind: 'power'; aboveW: number } | { kind: 'task_failed' } | { kind: 'device'; deviceHint: string; field: 'on' | 'locked' | 'position' | 'available'; equals: boolean | 'open' | 'closed' } | undefined {
  const t = raw.toLowerCase().replace(/\s+/g, ' ').trim();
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
