/**
 * F09 Learn by Demonstration (ABUD Home): the owner shows ABUD a sequence by doing it one command
 * at a time, then names it. The verified steps become a scene that runs by name later, with the
 * same preview, confirmation and safety checks as any scene.
 *
 * Scope: household commands typed or spoken at the PC by the owner. Mouse/keyboard recording of
 * other apps is deliberately not done. High-risk actions (unlocking, garage) are never recorded.
 */
import type { PlannedAction } from './nlu';
import type { Device } from './model';
import type { HomeScene } from './executor';

export type DemoCommand = { kind: 'start' } | { kind: 'save'; name: string } | { kind: 'cancel' } | { kind: 'status' };
export function demoCommand(text: string): DemoCommand | undefined {
  const t = text.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i, '').replace(/[.!]+$/, '');
  if (/^(?:\/rekam(?: mulai)?|mulai rekam(?:an)?(?: demonstrasi)?|rekam (?:demonstrasi|kebiasaan|langkah)(?: saya| aku| gue| gw)?|perhatikan (?:ya|baik-baik),? (?:aku|saya|gue|gw) (?:contohkan|ajarin|ajarkan))$/i.test(t)) return { kind: 'start' };
  const save = /^(?:\/rekam simpan|simpan (?:rekaman |demonstrasi )?(?:ini )?sebagai|selesai rekam(?:an)?,? simpan sebagai)\s+["“]?([^"”]{2,40})["”]?$/i.exec(t);
  if (save) return { kind: 'save', name: save[1].trim() };
  if (/^(?:\/rekam batal|batal(?:kan)? rekam(?:an)?|berhenti rekam(?:an)?)$/i.test(t)) return { kind: 'cancel' };
  if (/^(?:\/rekam status|lagi rekam\??|status rekaman)$/i.test(t)) return { kind: 'status' };
  return undefined;
}

export class DemoRecorder {
  private steps: PlannedAction[] | undefined;
  private skipped: string[] = [];
  get active() { return !!this.steps; }
  start() { this.steps = []; this.skipped = []; }
  cancel() { this.steps = undefined; this.skipped = []; }
  /** Records executed actions; high-risk ones are refused and reported back. */
  record(actions: PlannedAction[], devices: Device[]): string[] {
    if (!this.steps) return [];
    const refused: string[] = [];
    for (const a of actions) {
      const d = devices.find((x) => x.id === a.deviceId);
      const risk = d?.actions.find((x) => x.name === a.action)?.risk;
      if (!d || risk === 'high') { refused.push(d?.name ?? a.deviceId); this.skipped.push(d?.name ?? a.deviceId); continue; }
      // The last command for the same device and action wins ("lampu 50%" then "lampu 30%" keeps 30%).
      this.steps = this.steps.filter((s) => !(s.deviceId === a.deviceId && sameKind(s.action, a.action)));
      this.steps.push({ deviceId: a.deviceId, action: a.action, ...(a.params ? { params: { ...a.params } } : {}) });
      if (this.steps.length > 12) this.steps.shift();
    }
    return refused;
  }
  get count() { return this.steps?.length ?? 0; }
  /** The scene to save; undefined when nothing was recorded. */
  finish(name: string, existing: { name: string; aliases: string[] }[]): HomeScene | undefined {
    const steps = this.steps;
    if (!steps?.length) return undefined;
    const clean = name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (clean.length < 2) throw Error('Nama terlalu pendek.');
    const lower = clean.toLowerCase();
    if (existing.some((s) => s.name.toLowerCase() === lower || s.aliases.some((a) => a.toLowerCase() === lower))) throw Error(`Nama "${clean}" sudah dipakai scene lain.`);
    this.cancel();
    const base = lower.replace(/^mode\s+/, '');
    return { id: 'taught:' + Math.random().toString(36).slice(2, 10), name: /^mode\b/i.test(clean) ? clean : 'Mode ' + clean, aliases: [...new Set([lower, base])], steps };
  }
}
// power_on/power_off/toggle are one kind of change for a device, like set_brightness with itself.
const POWER = new Set(['power_on', 'power_off', 'toggle']);
const sameKind = (a: string, b: string) => a === b || (POWER.has(a) && POWER.has(b));
