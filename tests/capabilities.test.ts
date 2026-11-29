import { describe, expect, it } from 'vitest';
import { capabilitiesAnswer, capabilitiesQuestion } from '../shared/capabilities';

describe('capabilities question', () => {
  it('recognises the usual ways of asking', () => {
    for (const q of ['Apa saja yang bisa kamu lakukan, Abud?', 'kamu bisa apa aja?', 'bud, lo bisa ngapain aja', 'apa aja yang bisa lu kerjain buat gue', 'fitur kamu apa aja', 'What can you do?'])
      expect(capabilitiesQuestion(q), q).toBe(true);
  });
  it('does not catch real tasks', () => {
    for (const q of ['kamu bisa bantu bikin ppt?', 'apa saja yang bisa dilakukan di bali', 'bisa apa aja yang dijual di toko ini']) expect(capabilitiesQuestion(q), q).toBe(false);
  });
  it('answers with examples, shorter for voice', () => {
    expect(capabilitiesAnswer(false)).toMatch(/cek 5 email terbaru/);
    expect(capabilitiesAnswer(true).length).toBeLessThan(400);
  });
});
