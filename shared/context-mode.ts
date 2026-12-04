/**
 * CONTEXT SWITCH (roadmap, CORTEX module): one command changes several settings for a situation and
 * "mode normal" puts them back. Only settings the owner did not change by hand during the mode are
 * restored, so a manual choice is never undone. Nothing here detects games or meetings by itself.
 */
import type { Preferences } from './contracts';
import { normalizeCommand } from './colloquial';

export type ContextMode = 'rapat' | 'fokus' | 'game' | 'cepat' | 'dalam' | 'lokal' | 'otonom';
type Overrides = Partial<Pick<Preferences, 'muted' | 'autoRead' | 'bargeIn' | 'responseLength' | 'reducedMotion' | 'visualQuality' | 'animationIntensity' | 'ghostMode' | 'guardianLevel'>>;
export interface ModeProfile { label: string; summary: string; overrides: Overrides; osNotifications: boolean }

export const PROFILES: Record<ContextMode, ModeProfile> = {
  rapat: { label: 'Rapat', summary: 'suara ABUD dimatikan, jawaban singkat, notifikasi sistem ditahan (tetap masuk Inbox)', overrides: { muted: true, autoRead: false, bargeIn: false, responseLength: 'short' }, osNotifications: false },
  fokus: { label: 'Fokus', summary: 'jawaban singkat, tidak dibacakan, animasi dikurangi, notifikasi sistem ditahan (tetap masuk Inbox)', overrides: { autoRead: false, responseLength: 'short', reducedMotion: true }, osNotifications: false },
  // RC31 (CAI-23): the remaining assistant modes from the roadmap, on the same enter/restore mechanism.
  cepat: { label: 'Cepat', summary: 'jawaban singkat dan langsung, cocok untuk tanya cepat', overrides: { responseLength: 'short' }, osNotifications: true },
  dalam: { label: 'Mendalam', summary: 'jawaban lengkap dan terperinci untuk analisis atau belajar', overrides: { responseLength: 'detailed' }, osNotifications: true },
  lokal: { label: 'Lokal', summary: 'tanpa internet dan tanpa AI cloud (sama dengan Mode Hantu); hanya model di perangkat ini', overrides: { ghostMode: true }, osNotifications: true },
  otonom: { label: 'Otonom', summary: 'ABUD menjalankan langkah sampai level 3 tanpa bertanya lalu melapor; kirim/hapus/bayar dan terminal (level 4) tetap selalu minta izin', overrides: { guardianLevel: 3, responseLength: 'balanced' }, osNotifications: true },
  game: { label: 'Game', summary: 'tampilan 3D statis supaya GPU/CPU lega, suara dimatikan, notifikasi sistem ditahan (tetap masuk Inbox)', overrides: { visualQuality: 'static', animationIntensity: 0, reducedMotion: true, muted: true, autoRead: false }, osNotifications: false },
};

export interface ModeState { mode: ContextMode; since: string; saved: Overrides }

export function contextCommand(raw: string): { kind: 'enter'; mode: ContextMode } | { kind: 'exit' } | { kind: 'status' } | undefined {
  const t = normalizeCommand(raw).toLowerCase();
  if (/^(?:rapat(?:nya)?|game(?:nya)?|main\s+game(?:nya)?|fokus(?:nya)?)\s+sudah\s+selesai$|^sudah\s+selesai\s+(?:rapat|main\s+game|game|gaming|fokus)$|^balik\s+(?:ke\s+)?(?:mode\s+)?(?:normal|biasa)$/.test(t)) return { kind: 'exit' };
  if (/^(?:mode\s+(?:normal|biasa)|kembali\s+(?:ke\s+)?(?:mode\s+)?normal|keluar(?:\s+dari)?\s+mode\s+(?:rapat|meeting|fokus|focus|game|gaming|main\s+game|cepat|dalam|mendalam|lokal|otonom)|(?:matikan|selesai)\s+mode\s+(?:rapat|meeting|fokus|focus|game|gaming|cepat|dalam|mendalam|lokal|otonom))$/.test(t)) return { kind: 'exit' };
  if (/^(?:mode\s+apa(?:\s+sekarang)?|status\s+mode|lagi\s+mode\s+apa)$/.test(t)) return { kind: 'status' };
  const quick = /^(?:(?:aktifkan|nyalakan|masuk(?:\s+ke)?|pakai)\s+)?mode\s+(cepat|fast|singkat|dalam|mendalam|deep|detail|lokal|local|offline|otonom|autonomous|mandiri)$/.exec(t);
  if (quick) { const w = quick[1]; return { kind: 'enter', mode: /cepat|fast|singkat/.test(w) ? 'cepat' : /dalam|deep|detail/.test(w) ? 'dalam' : /lokal|local|offline/.test(w) ? 'lokal' : 'otonom' }; }
  const m = /^(?:(?:aktifkan|nyalakan|masuk(?:\s+ke)?|pakai)\s+)?mode\s+(rapat|meeting|fokus|focus|game|gaming|main\s+game)$/.exec(t) ?? /^(?:(?:saya\s+)?(?:mau|lagi|sedang|akan)\s+|saya\s+)(rapat|meeting|fokus(?:\s+kerja)?|main\s+game|gaming)(?:\s+dulu)?$/.exec(t);
  if (!m) return undefined;
  const w = m[1];
  return { kind: 'enter', mode: /rapat|meeting/.test(w) ? 'rapat' : /fokus|focus/.test(w) ? 'fokus' : 'game' };
}

/** Enter a mode: remember the current values of the keys it changes (from before any earlier mode), then apply. */
export function enterMode(prefs: Preferences, current: ModeState | undefined, mode: ContextMode, now = new Date()): { prefs: Preferences; state: ModeState } {
  const base = current ? exitMode(prefs, current).prefs : prefs;
  const o = PROFILES[mode].overrides;
  const saved = Object.fromEntries(Object.keys(o).map((k) => [k, base[k as keyof Overrides]])) as Overrides;
  return { prefs: { ...base, ...o }, state: { mode, since: now.toISOString(), saved } };
}

/** Leave a mode: restore each saved value unless the owner changed that setting by hand meanwhile. */
export function exitMode(prefs: Preferences, state: ModeState): { prefs: Preferences; kept: string[] } {
  const o = PROFILES[state.mode]?.overrides ?? {};
  const next = { ...prefs } as Record<string, unknown>, kept: string[] = [];
  for (const [k, v] of Object.entries(state.saved)) {
    if (next[k] === (o as Record<string, unknown>)[k]) next[k] = v; else kept.push(k);
  }
  return { prefs: next as unknown as Preferences, kept };
}

export function validModeState(x: unknown): ModeState | undefined {
  const s = x as ModeState;
  if (!s || typeof s !== 'object' || !(s.mode in PROFILES) || typeof s.since !== 'string' || !s.saved || typeof s.saved !== 'object') return undefined;
  const allowed = new Set(Object.keys(PROFILES[s.mode].overrides));
  if (Object.keys(s.saved).some((k) => !allowed.has(k))) return undefined;
  return { mode: s.mode, since: s.since, saved: s.saved };
}
