import { describe, it, expect } from 'vitest';
import { detectMood, moodGuidance } from '../electron/core/emotion';
import { conversationWire } from '../electron/conversation-core';

const mood = (t: string) => detectMood(t).mood;

describe('emotion and humor awareness', () => {
  it('reads common Indonesian feelings, formal and slang', () => {
    expect(mood('Bud gw lagi sedih banget, baru putus sama pacar')).toBe('sad');
    expect(mood('capek bgt hari ini abis begadang')).toBe('tired');
    expect(mood('stres parah deadline numpuk semua')).toBe('stressed');
    expect(mood('kesel banget sama bos gw')).toBe('angry');
    expect(mood('gw deg-degan mau interview besok')).toBe('anxious');
    expect(mood('akhirnya gw lulus sidang!!')).toBe('happy');
    expect(mood('makasih banyak bud, lo the best')).toBe('grateful');
    expect(mood('I feel so lonely today')).toBe('sad');
  });

  it('recognises jokes and playful swearing instead of anger', () => {
    expect(mood('wkwkwk anjir lucu banget')).toBe('joking');
    expect(mood('hahaha becanda doang bud')).toBe('joking');
    expect(detectMood('ngakak gw 🤣').joking).toBe(true);
  });

  it('respects negation', () => {
    expect(mood('gw gak capek kok, lanjut aja')).toBe('neutral');
    expect(mood('nggak sedih, cuma nanya')).toBe('neutral');
  });

  it('stays neutral for ordinary requests and hyperbole', () => {
    expect(mood('buatin ppt dari artikel ini')).toBe('neutral');
    expect(mood('cek RAM PC gw')).toBe('neutral');
    expect(mood('mati gaya nih gak ada kerjaan')).toBe('neutral');
  });

  it('flags explicit self-harm ideation as crisis, never as a joke', () => {
    expect(mood('gw pengen bunuh diri aja')).toBe('crisis');
    expect(mood('kadang kepikiran mengakhiri hidup wkwk')).toBe('crisis');
    expect(moodGuidance(detectMood('i want to kill myself'))).toMatch(/112|119/);
  });

  it('intensity rises with intensifiers', () => {
    expect(detectMood('sedih').intensity).toBe(1);
    expect(detectMood('sedih banget').intensity).toBeGreaterThan(1);
  });

  it('guidance is tone-only and empty when neutral', () => {
    expect(moodGuidance(detectMood('jam berapa sekarang'))).toBe('');
    const g = moodGuidance(detectMood('capek banget'), 'voice');
    expect(g).toMatch(/capek/);
    expect(g).toMatch(/satu kalimat/);
    expect(g).toMatch(/jangan sebut analisis/);
  });

  it('cloud dialogue prompt carries the mood guidance', () => {
    const wire = conversationWire('gw lagi sedih banget bud', [], undefined, 'casual', 'short', 'text');
    expect(wire[0].content).toMatch(/terdengar sedih/);
    const neutral = conversationWire('jam berapa sekarang', [], undefined, 'casual', 'short', 'text');
    expect(neutral[0].content).not.toMatch(/Konteks emosi/);
  });
});
