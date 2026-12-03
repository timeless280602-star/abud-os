import { describe, expect, it } from 'vitest';
import { enrollVoice, matchVoice, voiceFrames, wavSamples, isVoicePrint } from '../shared/speaker';
import { encodeWav } from '../src/voice';
import { transcriptChunks, minutesDocument } from '../electron/meeting-notes';
import { execFileSync } from 'node:child_process';

const SR = 16000;
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5; }
/** A synthetic "voice": harmonics of f0 shaped by formant peaks, cut into syllables, with a little noise. */
function voice(f0: number, formants: [number, number][], seconds: number, seed: number, phase = 0): Float32Array {
  const n = Math.floor(SR * seconds), r = rng(seed), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR, vib = 1 + 0.02 * Math.sin(2 * Math.PI * 5 * t);
    let v = 0;
    for (let k = 1; k < 30; k++) {
      const f = f0 * k * vib;
      const g = formants.reduce((s, [ff, gg]) => s + gg * Math.exp(-(((f - ff) / 160) ** 2)), 0.02);
      v += (g * Math.sin(2 * Math.PI * f0 * k * t + k * phase)) / k;
    }
    const syl = Math.sin(2 * Math.PI * 3 * t + phase) > -0.3 ? 1 : 0;
    out[i] = 0.3 * v * syl + 0.002 * r();
  }
  return out;
}
const owner = (s: number) => voice(115, [[700, 1], [1200, 0.6], [2600, 0.3]], 3, s, s * 0.7);
const guest = (s: number) => voice(225, [[400, 1], [2300, 0.8], [3200, 0.4]], 3, s, s * 0.3);

describe('RC30 owner voice (VOI-22)', () => {
  const print = enrollVoice([owner(1), owner(2), owner(3)]);
  it('builds a valid print and recognises the owner but not a guest', () => {
    expect(isVoicePrint(print)).toBe(true);
    expect(matchVoice(owner(7), print).verdict).toBe('owner');
    expect(matchVoice(guest(8), print).verdict).toBe('other');
  });
  it('round-trips the hands-free WAV and stays undecided on very short audio', () => {
    const wav = encodeWav(owner(9), SR);
    expect(matchVoice(wavSamples(wav), print).verdict).toBe('owner');
    expect(matchVoice(owner(9).slice(0, 3000), print).verdict).toBe('unknown');
    expect(wavSamples(new Uint8Array(10)).length).toBe(0);
  });
  it('refuses enrolment from silence', () => {
    expect(() => enrollVoice([new Float32Array(1000), new Float32Array(1000)])).toThrow(/terlalu pendek/);
    expect(voiceFrames(new Float32Array(100))).toEqual([]);
    expect(isVoicePrint({ version: 1, center: [], scale: [], threshold: 1 })).toBe(false);
  });
});

describe('RC30 meeting speakers (PRD-11)', () => {
  const segs = [{ start: 0, end: 3, text: 'Halo semua', speaker: 'Pembicara 1' }, { start: 3, end: 6, text: 'Siap', speaker: 'Pembicara 2' }];
  it('labels lines only when more than one speaker was found', () => {
    expect(transcriptChunks(segs)[0]).toBe('[00:00:00] Pembicara 1: Halo semua\n[00:00:03] Pembicara 2: Siap');
    expect(transcriptChunks(segs.map((s) => ({ ...s, speaker: 'Pembicara 1' })))[0]).toBe('[00:00:00] Halo semua\n[00:00:03] Siap');
    expect(minutesDocument('Rapat', 'x', segs, { duration: 6, device: 'cpu', model: 'm', file: 'a.wav' }).body).toMatch(/2 pembicara \(perkiraan dari suara\)/);
  });
  it('python diarization separates two synthetic voices', () => {
    let py = '';
    for (const c of ['python3', 'python']) { try { execFileSync(c, ['-c', 'import numpy'], { stdio: 'ignore' }); py = c; break; } catch { /* next */ } }
    if (!py) return;
    expect(execFileSync(py, ['-I', 'python/test_diarize.py'], { encoding: 'utf8' })).toContain('diarize ok');
  });
});
