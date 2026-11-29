/**
 * CONTEXT SWITCH (roadmap, CORTEX module): one command changes several settings for a situation and
 * "mode normal" puts them back. Only settings the owner did not change by hand during the mode are
 * restored, so a manual choice is never undone. Nothing here detects games or meetings by itself.
 */
import type { Preferences } from './contracts';
import { normalizeCommand } from './colloquial';

export type ContextMode = 'rapat' | 'fokus' | 'game';
type Overrides = Partial<Pick<Preferences, 'muted' | 'autoRead' | 'bargeIn' | 'responseLength' | 'reducedMotion' | 'visualQuality' | 'animationIntensity'>>;
export interface ModeProfile { label: string; summary: string; overrides: Overrides; osNotifications: boolean }

export const PROFILES: Record<ContextMode, ModeProfile> = {
  rapat: { label: 'Rapat', summary: 'suara ABUD dimatikan, jawaban singkat, notifikasi sistem ditahan (tetap masuk Inbox)', overrides: { muted: true, autoRead: false, bargeIn: false, responseLength: 'short' }, osNotifications: false },
  fokus: { label: 'Fokus', summary: 'jawaban singkat, tidak dibacakan, animasi dikurangi, notifikasi sistem ditahan (tetap masuk Inbox)', overrides: { autoRead: false, responseLength: 'short', reducedMotion: true }, osNotifications: false },
  game: { label: 'Game', summary: 'tampilan 3D statis supaya GPU/CPU lega, suara dimatikan, notifikasi sistem ditahan (tetap masuk Inbox)', overrides: { visualQuality: 'static', animationIntensity: 0, reducedMotion: true, muted: true, autoRead: false }, osNotifications: false },
};

export interface ModeState { mode: ContextMode; since: string; saved: Overrides }

export function contextCommand(raw: string): { kind: 'enter'; mode: ContextMode } | { kind: 'exit' } | { kind: 'status' } | undefined {
  const t = normalizeCommand(raw).toLowerCase();
  if (/^(?:rapat(?:nya)?|game(?:nya)?|main\s+game(?:nya)?|fokus(?:nya)?)\s+sudah\s+selesai$|^sudah\s+selesai\s+(?:rapat|main\s+game|game|gaming|fokus)$|^balik\s+(?:ke\s+)?(?:mode\s+)?(?:normal|biasa)$/.test(t)) return { kind: 'exit' };
  if (/^(?:mode\s+(?:normal|biasa)|kembali\s+(?:ke\s+)?(?:mode\s+)?normal|keluar(?:\s+dari)?\s+mode\s+(?:rapat|meeting|fokus|focus|game|gaming|main\s+game)|(?:matikan|selesai)\s+mode\s+(?:rapat|meeting|fokus|focus|game|gaming))$/.test(t)) return { kind: 'exit' };
  if (/^(?:mode\s+apa(?:\s+sekarang)?|status\s+mode|lagi\s+mode\s+apa)$/.test(t)) return { kind: 'status' };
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
