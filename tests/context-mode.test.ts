import { describe, expect, it } from 'vitest';
import { contextCommand, enterMode, exitMode, validModeState, PROFILES } from '../shared/context-mode';
import type { Preferences } from '../shared/contracts';

const prefs = { muted: false, autoRead: true, bargeIn: true, responseLength: 'detailed', reducedMotion: false, visualQuality: 'high', animationIntensity: 0.7, nickname: 'bara' } as unknown as Preferences;

describe('contextCommand', () => {
  it('reads modes, exit and status', () => {
    expect(contextCommand('mode rapat')).toEqual({ kind: 'enter', mode: 'rapat' });
    expect(contextCommand('Bud, aktifkan mode meeting dong')).toEqual({ kind: 'enter', mode: 'rapat' });
    expect(contextCommand('gue mau main game dulu')).toEqual({ kind: 'enter', mode: 'game' });
    expect(contextCommand('aku lagi fokus')).toEqual({ kind: 'enter', mode: 'fokus' });
    expect(contextCommand('mode normal')).toEqual({ kind: 'exit' });
    expect(contextCommand('keluar dari mode game')).toEqual({ kind: 'exit' });
    expect(contextCommand('mode apa sekarang?')).toEqual({ kind: 'status' });
  });
  it('leaves other modes and normal chat alone', () => {
    for (const t of ['mode mini', 'mode hantu', 'rapat jam berapa besok?', 'apa itu mode fokus di android?']) expect(contextCommand(t), t).toBeUndefined();
  });
});

describe('enterMode / exitMode', () => {
  it('applies a profile and restores it', () => {
    const { prefs: on, state } = enterMode(prefs, undefined, 'rapat', new Date('2026-11-29T10:00:00Z'));
    expect(on).toMatchObject({ muted: true, autoRead: false, bargeIn: false, responseLength: 'short', nickname: 'bara' });
    expect(state).toEqual({ mode: 'rapat', since: '2026-11-29T10:00:00.000Z', saved: { muted: false, autoRead: true, bargeIn: true, responseLength: 'detailed' } });
    expect(exitMode(on, state).prefs).toEqual(prefs);
  });
  it('keeps a setting the owner changed by hand during the mode', () => {
    const { prefs: on, state } = enterMode(prefs, undefined, 'game');
    const touched = { ...on, muted: false };
    const out = exitMode(touched, state);
    expect(out.kept).toEqual(['muted']);
    expect(out.prefs).toMatchObject({ muted: false, visualQuality: 'high', animationIntensity: 0.7, reducedMotion: false, autoRead: true });
  });
  it('switching modes restores from the original values, not the previous mode', () => {
    const a = enterMode(prefs, undefined, 'game');
    const b = enterMode(a.prefs, a.state, 'fokus');
    expect(b.prefs).toMatchObject({ visualQuality: 'high', muted: false, reducedMotion: true, responseLength: 'short' });
    expect(exitMode(b.prefs, b.state).prefs).toEqual(prefs);
  });
  it('validates a stored state', () => {
    expect(validModeState({ mode: 'rapat', since: 'x', saved: { muted: false } })).toBeTruthy();
    expect(validModeState({ mode: 'rapat', since: 'x', saved: { guardianLevel: 4 } })).toBeUndefined();
    expect(validModeState({ mode: 'hack', since: 'x', saved: {} })).toBeUndefined();
    expect(Object.keys(PROFILES)).toEqual(['rapat', 'fokus', 'cepat', 'dalam', 'lokal', 'otonom', 'game']);
  });
});
