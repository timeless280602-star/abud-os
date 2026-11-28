import { describe, expect, it } from 'vitest';
import { VoiceSession, classifyInterruption, bargeInThreshold, speechPlan, SpeechMemory } from '../src/voice-session';
import { TurnDetector } from '../src/voice';

describe('voice state machine', () => {
  it('follows legal transitions and refuses illegal ones', () => {
    const seen: string[] = [];
    const s = new VoiceSession(() => 0, (x) => seen.push(x));
    expect(s.to('listening')).toBe(true);
    expect(s.to('speaking')).toBe(true);
    expect(s.to('interrupted', 'barge-in')).toBe(true);
    expect(s.to('processing')).toBe(true);
    expect(s.to('detecting')).toBe(false); // processing → detecting is not a real step
    expect(s.state).toBe('processing');
    expect(s.to('idle')).toBe(true); // stop is always allowed
    expect(seen).toEqual(['listening', 'speaking', 'interrupted', 'processing', 'idle']);
  });
  it('measures barge-in latency from speech onset to playback stop', () => {
    let t = 1000; const s = new VoiceSession(() => t);
    s.speechOnset(1000); t = 1130; expect(s.playbackStopped()).toBe(130);
    s.speechOnset(2000); expect(s.playbackStopped(2210)).toBe(210);
    expect(s.latencyStats()).toMatchObject({ count: 2, max: 210 });
    expect(s.playbackStopped(3000)).toBeUndefined(); // no onset pending
  });
});

describe('interruption intent', () => {
  it.each([
    ['stop', 'stop'], ['Stop dulu, gw mau ngomong', 'stop'], ['udah diem', 'stop'], ['cukup', 'stop'],
    ['bentar dulu', 'pause'], ['tunggu ya', 'pause'],
    ['lanjut', 'resume'], ['lanjutin aja', 'resume'], ['oke terusin', 'resume'], ['continue', 'resume'],
    ['ulang bagian terakhir', 'repeat'], ['ulangi', 'repeat'], ['say that again', 'repeat'],
    ['batalin aja', 'cancel-task'], ['nggak jadi', 'cancel-task'], ['stop prosesnya', 'cancel-task'],
    ['lanjutin kerjaan sebelumnya yang soal laporan Excel itu ya', 'new'],
    ['stop motor itu harganya berapa', 'new'], ['cari alternatif yang lebih bagus', 'new'],
  ])('%s → %s', (text, want) => expect(classifyInterruption(text)).toBe(want));
});

describe('echo-aware barge-in gate', () => {
  it('raises the threshold with playback level and keeps the floor when silent', () => {
    expect(bargeInThreshold(0.03, 0)).toBe(0.03);
    expect(bargeInThreshold(0.03, 0.2)).toBeCloseTo(0.12);
    expect(bargeInThreshold(0.03, NaN)).toBe(0.03);
  });
  it('turn detector ignores echo-level audio but fires on louder real speech within ~100 ms', () => {
    const rate = 48000, frame = 512; // 10.7 ms frames, same as the capture worklet
    let out = 0.1; // ABUD is speaking at this RMS
    const det = new TurnDetector(rate, 0.02, 600, () => bargeInThreshold(0.02, out));
    const tone = (rms: number) => Float32Array.from({ length: frame }, (_, i) => Math.sin(i / 3) * rms * Math.SQRT2);
    for (let i = 0; i < 30; i++) det.push(tone(0.05)); // echo at half the playback level
    expect(det.speaking).toBe(false);
    let ms = 0; while (!det.speaking && ms < 400) { det.push(tone(0.2)); ms += (frame / rate) * 1000; }
    expect(det.speaking).toBe(true);
    expect(ms).toBeLessThan(130);
    out = 0;
  });
});

describe('speech plan and resume memory', () => {
  it('starts with a short chunk and keeps all words', () => {
    const text = 'Kalimat pertama yang cukup pendek. ' + 'Ini kalimat penjelasan berikutnya yang lebih panjang dan detail. '.repeat(20);
    const plan = speechPlan([text]);
    expect(plan[0].length).toBeLessThanOrEqual(180);
    expect(plan.join(' ').replace(/\s+/g, ' ')).toBe(text.trim().replace(/\s+/g, ' '));
    expect(plan.length).toBeGreaterThan(2);
  });
  it('remembers the unsaid remainder for "lanjut" and the last chunk for "ulang"', () => {
    const m = new SpeechMemory();
    m.set(['b', 'c'], 'a', true);
    expect(m.repeat()).toEqual({ chunks: ['a'], privateLocal: true });
    expect(m.resume()).toEqual({ chunks: ['b', 'c'], privateLocal: true });
    expect(m.resume()).toBeUndefined();
  });
});
