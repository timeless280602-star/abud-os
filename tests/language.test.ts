import { describe, expect, it } from 'vitest';
import { replyLanguage, languageGuidance } from '../shared/intel/language';
import { turnGuidance } from '../shared/intel/writing';

describe('reply in the language the owner speaks (field transcript 2026-11-29)', () => {
  it('Arabic, including Arabic written in Latin letters by speech-to-text', () => {
    for (const t of ["Nuredu anta takalam bilogat arabiya ma'ana ya'bud", 'Amm, hal anta tetap kalah belugat arubiah', "Naham, uridu anta takallam bilogotul arabiyah ma'i", 'Ah, kaifar halk ya, Abood?', 'كيف حالك يا عبود', 'No, ketika saya bicara dengan bahasa Arab, jawab dengan bahasa Arab juga.'])
      expect(replyLanguage(t), t).toBe('ar');
  });
  it('English is answered in English', () => {
    expect(replyLanguage("Hai, what's up, man, ya, abud.")).toBe('en');
    expect(replyLanguage('can you explain how this works?')).toBe('en');
  });
  it('Indonesian stays Indonesian, and the name Abud is never a word to translate', () => {
    expect(replyLanguage('Oke, Abud, apa aja yang bisa lo lakuin?')).toBe('id');
    expect(replyLanguage('hari ini baik, gak ada yang perlu saya lakuin')).toBe('id');
    expect(languageGuidance('kaifa haluk ya abud')).toMatch(/jangan terjemahkan/);
    expect(turnGuidance('kaifa haluk ya abud', 'voice')).toMatch(/Jawab sepenuhnya dalam bahasa Arab/);
    expect(turnGuidance("what's up man", 'voice')).toMatch(/Reply fully in natural English/);
  });
});

import { conciseVoiceAnswer } from '../electron/conversation-style';
describe('voice answers are never cut into fragments', () => {
  const long = 'Bronkoskopi adalah pemeriksaan saluran napas dengan selang tipis berkamera (bronkoskop). Ada dua jenis: fleksibel untuk diagnosis (mis. bilasan dan aspirasi bronkus) dan terapeutik (mis. biopsi). '.repeat(4);
  it('keeps research and explanation answers whole', () => {
    expect(conciseVoiceAnswer(long, 'Buat sebuah riset mengenai bagaimana prosedural bronkoskopi')).toBe(long);
    expect(conciseVoiceAnswer(long, 'coba jelasin ke saya seolah kamu jelasin ke anak umur 5 tahun')).toBe(long);
  });
  it('a shortened answer starts at a real sentence and keeps abbreviations intact', () => {
    const out = conciseVoiceAnswer(long, 'gimana menurutmu');
    expect(out.startsWith('Bronkoskopi adalah')).toBe(true);
    expect(out).not.toMatch(/^aspirasi|^[a-z]/);
  });
});
