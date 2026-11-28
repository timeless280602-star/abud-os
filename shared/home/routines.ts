/**
 * ABUD Home routines: scheduled household actions created from natural language
 * ("setiap hari jam 18.00 nyalain lampu teras"), previewed and confirmed before they are saved.
 *
 * Only time triggers are supported. Condition triggers (dark outside, motion, presence) need sensors
 * and are refused with an explanation rather than guessed. Routines run locally on the PC, never
 * catch up on missed runs, and can never perform high-risk actions (enforced by the safety engine).
 */
import type { Device } from './model';
import { normalizeHome, parseHomeCommand, type HomeIntent, type PlannedAction, type Scene } from './nlu';

export interface TimeTrigger { kind: 'time'; at: string; days: number[] } // days: 0 = Minggu … 6 = Sabtu
export interface HomeRoutine {
  id: string; name: string; trigger: TimeTrigger; steps: PlannedAction[]; sceneId?: string;
  enabled: boolean; createdAt: number; lastRunAt?: number; lastResult?: string;
}
export type RoutineIntent =
  | { kind: 'routine'; trigger: TimeTrigger; steps: PlannedAction[]; sceneId?: string; summary: string }
  | { kind: 'clarify'; question: string; options: { id: string; label: string }[] }
  | { kind: 'unsupported'; reason: string };

const DAY: Record<string, number> = { minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
export const DAY_NAME = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ALL = [0, 1, 2, 3, 4, 5, 6];

/** Extracts "jam 18.00", "pukul 6 sore", "jam 22:30" and the days; returns the text without them. */
export function parseSchedule(t: string): { trigger: TimeTrigger; rest: string } | undefined {
  const m = /\b(?:jam|pukul|at)\s+(\d{1,2})(?:[.:](\d{2}))?(?:\s*(pagi|siang|sore|malam|am|pm))?\b/.exec(t);
  if (!m) return undefined;
  let h = Number(m[1]); const min = Number(m[2] ?? 0), part = m[3];
  if ((part === 'sore' || part === 'malam' || part === 'pm') && h < 12) h += 12;
  if (part === 'siang' && h < 11) h += 12;
  if ((part === 'pagi' || part === 'am') && h === 12) h = 0;
  if (part === 'malam' && h === 24) h = 0;
  if (h > 23 || min > 59) return undefined;
  let days = ALL;
  if (/\b(?:hari kerja|weekday|weekdays|senin sampai jumat|senin-jumat)\b/.test(t)) days = [1, 2, 3, 4, 5];
  else if (/\b(?:akhir pekan|weekend|sabtu minggu|sabtu dan minggu)\b/.test(t)) days = [0, 6];
  else {
    const named = [...t.matchAll(/\b(?:setiap|tiap|hari|every)?\s*(minggu|ahad|senin|selasa|rabu|kamis|jumat|jum'at|sabtu|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)].map((x) => DAY[x[1]]);
    if (named.length) days = [...new Set(named)].sort();
  }
  const rest = t.replace(m[0], ' ')
    .replace(/\b(?:setiap|tiap|every)\s+(?:hari|harinya|day)\b|\b(?:setiap|tiap|every)\b|\b(?:hari kerja|weekdays?|akhir pekan|weekend|senin sampai jumat|senin-jumat)\b/g, ' ')
    .replace(/\b(?:hari\s+)?(?:minggu|ahad|senin|selasa|rabu|kamis|jumat|jum'at|sabtu|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g, ' ')
    .replace(/\b(?:dan|and)\s*$/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return { trigger: { kind: 'time', at: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, days }, rest };
}

export function describeTrigger(tr: TimeTrigger) {
  const d = tr.days.length === 7 ? 'setiap hari' : tr.days.join() === '1,2,3,4,5' ? 'hari kerja' : tr.days.join() === '0,6' ? 'akhir pekan' : 'setiap ' + tr.days.map((x) => DAY_NAME[x]).join(', ');
  return `${d} jam ${tr.at}`;
}

/** Recognises a routine request. Undefined when the text is not a scheduled/conditional household request. */
export function parseRoutine(raw: string, devices: Device[], scenes: (Scene & { steps?: PlannedAction[] })[] = []): RoutineIntent | undefined {
  const t = normalizeHome(raw);
  const conditional = /\b(?:kalau|jika|apabila|when|if|whenever|saat)\b/.test(t);
  const sched = parseSchedule(t);
  if (!sched) {
    if (conditional && parseHomeCommand(t.replace(/\b(?:kalau|jika|apabila|when|if|whenever|saat)\b.*$/, ''), devices, scenes)) {
      return { kind: 'unsupported', reason: 'Pemicu berdasarkan kondisi (gelap, sensor gerak, ada orang) belum didukung karena butuh sensor yang terverifikasi. Sebutkan jamnya, misalnya "setiap hari jam 18.00 nyalain lampu teras".' };
    }
    return undefined;
  }
  if (conditional) return { kind: 'unsupported', reason: 'Rutinitas saat ini hanya berdasarkan jam, tanpa syarat tambahan. Ulangi tanpa "kalau/jika", misalnya "setiap hari jam 18.00 nyalain lampu teras".' };
  const intent: HomeIntent | undefined = parseHomeCommand(sched.rest, devices, scenes);
  if (!intent) return undefined;
  if (intent.kind === 'clarify' || intent.kind === 'unsupported') return intent;
  if (intent.kind === 'query') return { kind: 'unsupported', reason: 'Rutinitas hanya untuk menjalankan aksi, bukan pengecekan status.' };
  const when = describeTrigger(sched.trigger);
  if (intent.kind === 'scene') {
    const sc = scenes.find((s) => s.id === intent.sceneId);
    return { kind: 'routine', trigger: sched.trigger, steps: sc?.steps ?? [], sceneId: intent.sceneId, summary: `${intent.name}, ${when}` };
  }
  return { kind: 'routine', trigger: sched.trigger, steps: intent.actions, summary: `${intent.summary}, ${when}` };
}

/**
 * Routines whose time falls in (since, now], on a matching local weekday. A window longer than
 * maxLagMs (PC asleep, ABUD closed) is not caught up: those runs are reported as missed instead.
 */
export function dueRoutines(routines: HomeRoutine[], since: number, now: number, maxLagMs = 120_000): { due: HomeRoutine[]; missed: HomeRoutine[] } {
  const due: HomeRoutine[] = [], missed: HomeRoutine[] = [];
  if (now <= since) return { due, missed };
  for (const r of routines) {
    if (!r.enabled) continue;
    const [h, m] = r.trigger.at.split(':').map(Number);
    // Check today's and yesterday's slot so a window spanning midnight is handled.
    for (const back of [0, 1]) {
      const d = new Date(now); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0);
      const at = d.getTime();
      if (at <= since || at > now || !r.trigger.days.includes(d.getDay()) || (r.lastRunAt ?? 0) >= at) continue;
      (now - at <= maxLagMs ? due : missed).push(r);
      break;
    }
  }
  return { due, missed };
}
