import { describe, expect, it } from 'vitest';
import { readEmotion, emotionGuidance } from '../shared/intel/emotion';

describe('readEmotion', () => {
  it('reads Indonesian slang moods', () => {
    expect(readEmotion('capek banget lembur terus').mood).toBe('lelah');
    expect(readEmotion('kesel bgt sama klien hari ini').mood).toBe('marah');
    expect(readEmotion('aku deg-degan besok interview').mood).toBe('cemas');
    expect(readEmotion('galau, ditolak lagi 😢').mood).toBe('sedih');
    expect(readEmotion('yes akhirnya lulus sidang!! 🎉').mood).toBe('senang');
    expect(readEmotion('jadwal rapat besok jam berapa').mood).toBe('netral');
  });
  it('sees jokes, sarcasm and venting', () => {
    const j = readEmotion('wkwkwk kodingan gue jalan pas dosen liat doang');
    expect(j.joking).toBe(true);
    const tiredJoke = readEmotion('capek bgt wkwk');
    expect(tiredJoke.mood).toBe('lelah'); expect(tiredJoke.joking).toBe(true);
    const s = readEmotion('makasih banget ya, error lagi 🙄');
    expect(s.sarcasm).toBe(true); expect(s.joking).toBe(false); expect(s.mood).not.toBe('senang');
    expect(readEmotion('aku cuma mau curhat, gak usah kasih solusi').venting).toBe(true);
  });
  it('treats self-harm talk as a crisis with a safety-first hint', () => {
    const e = readEmotion('rasanya pengen mati aja');
    expect(e.mood).toBe('krisis');
    const g = emotionGuidance(e);
    expect(g).toMatch(/119/); expect(g).toMatch(/jangan bercanda/i);
  });
  it('adds nothing for neutral turns and never lets ABUD claim feelings', () => {
    expect(emotionGuidance(readEmotion('buka spotify'))).toBe('');
    const g = emotionGuidance(readEmotion('wkwk lucu banget'));
    expect(g).toMatch(/humor ringan/); expect(g).toMatch(/Jangan mengaku punya perasaan/);
  });
});

describe('turnGuidance next to the main mood hint', () => {
  it('adds only sarcasm and venting, never a second mood hint', async () => {
    const { turnGuidance } = await import('../shared/intel/writing');
    expect(turnGuidance('capek bgt lembur terus')).not.toMatch(/terdengar lelah/);
    expect(turnGuidance('wah pinter banget sih, salah lagi 🙄')).toMatch(/sarkas/);
    expect(turnGuidance('aku cuma mau curhat, dengerin aja')).toMatch(/didengarkan/);
    expect(turnGuidance('kadang kepikiran mengakhiri hidup')).toBe('');
  });
});
