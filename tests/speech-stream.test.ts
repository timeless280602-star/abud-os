// RC25 streaming speech: speak the first sentences while the answer is still being written.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SpeechStream, alignPrefix } from '../src/voice-session';
import { speechChunks } from '../src/audio';

const feed = (s: SpeechStream, parts: string[]) => parts.flatMap((p) => s.push(p));

describe('SpeechStream', () => {
  it('releases the first whole sentence early and the rest after the answer', () => {
    const s = new SpeechStream(speechChunks);
    const early = feed(s, ['Hai ', 'Bara! ', 'Hari ini ', 'cerah. Suhu ', 'sekitar 30 derajat ']);
    expect(early).toEqual(['Hai Bara! Hari ini cerah.']);
    expect(feed(s, ['dan angin pelan. ', 'Jangan lupa ', 'minum air ya, ', 'terutama siang nanti. '])).toEqual(['Suhu sekitar 30 derajat dan angin pelan.', 'Jangan lupa minum air ya, terutama siang nanti.']);
    expect(s.finish('Hai Bara! Hari ini cerah. Suhu sekitar 30 derajat dan angin pelan. Jangan lupa minum air ya, terutama siang nanti. Sampai jumpa.')).toEqual(['Sampai jumpa.']);
  });
  it('never speaks reasoning, markup or code, and waits for the final text instead', () => {
    const s = new SpeechStream(speechChunks);
    expect(feed(s, ['<think>pengguna ', 'minta cuaca. </think>', 'Cuaca hari ini cerah sekali. '])).toEqual(['Cuaca hari ini cerah sekali.']);
    const m = new SpeechStream(speechChunks);
    expect(feed(m, ['Ini kodenya: ```js\nconsole.log(1)\n``` selesai. '])).toEqual([]);
    expect(m.finish('Ini kodenya: ```js\nconsole.log(1)\n``` selesai.')).toBeUndefined();
    const w = new SpeechStream(speechChunks);
    expect(feed(w, ['Oke, aku ingat itu. <working_memory>- **Nama**: Bara</working_memory>'])).toEqual(['Oke, aku ingat itu.']);
    expect(w.finish('Oke, aku ingat itu.')).toEqual([]);
  });
  it('nothing streamed means the normal path; a rewritten answer continues after the last spoken words or stays silent', () => {
    expect(new SpeechStream(speechChunks).finish('Halo.')).toBeUndefined();
    const s = new SpeechStream(speechChunks);
    feed(s, ['Jawabannya adalah empat puluh dua. ']);
    expect(s.finish('Catatan koreksi: angka diperiksa.\n\nJawabannya adalah empat puluh dua. Itu saja.')).toEqual(['Itu saja.']);
    expect(s.finish('Sesuatu yang benar-benar lain.')).toEqual([]);
  });
  it('alignPrefix ignores whitespace differences only', () => {
    expect(alignPrefix('Halo  dunia. Lagi', 'Halo dunia.')).toBe(12);
    expect(alignPrefix('Halo dunia', 'Halo bumi')).toBe(-1);
  });
});

describe('wiring', () => {
  it('streamed speech runs beside the chat, only during a chat, and Stop ends it', () => {
    const m = readFileSync('electron/main.ts', 'utf8');
    const c = m.slice(m.indexOf('case "ttsStream"'), m.indexOf('case "testGroq"'));
    expect(c).toMatch(/const running=active;if\(!running\)throw/);
    expect(c).toMatch(/AbortSignal\.any\(\[c\.signal,running\.signal\]\)/);
    expect(c).not.toMatch(/exclusive\(/);
    expect(m).toMatch(/case "tts": return exclusive\(s=>speechFor\(input,s\)\);/);
    expect(m).toMatch(/case "stop":\n\s*pendingReadOffer\.clear\(\);stopWake\(\);streamSpeechCtl\?\.abort\(\);/);
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toMatch(/e\.type === "provider" && live\.current/);
    expect(app).toMatch(/prefsNow\?\.autoRead && !prefsNow\.muted/);
    expect(app).toMatch(/privateLocal\?"ttsLocal":streaming\?"ttsStream":"tts"/);
  });
});
