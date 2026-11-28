import { describe, expect, it } from 'vitest';
import { checkActionClaim, checkArithmetic, checkLanguage, checkLinks, readNumber, reviewAnswer } from '../shared/intel/self-check';

describe('self-check: arithmetic', () => {
  it('reads Indonesian and English number formats', () => {
    expect(readNumber('1.250.000')).toContain(1250000);
    expect(readNumber('2,5')).toEqual([2.5]);
    expect(readNumber('1.234,5')).toEqual([1234.5]);
    expect(readNumber('1,234.5')).toEqual([1234.5]);
    expect(readNumber('3.14')).toEqual([3.14]);
  });
  it('flags a wrong result and gives the right one', () => {
    const [i] = checkArithmetic('Jadi totalnya 12 x 13 = 146 rupiah.');
    expect(i.kind).toBe('arithmetic');
    expect(i.detail).toMatch(/= 156, bukan 146/);
  });
  it('respects precedence and accepts correct or rounded answers', () => {
    expect(checkArithmetic('2 + 3 x 4 = 14')).toEqual([]);
    expect(checkArithmetic('2 + 3 x 4 = 20')).toHaveLength(1);
    expect(checkArithmetic('10 / 3 = 3,33')).toEqual([]);
    expect(checkArithmetic('Rp1.500.000 x 12 = 18.000.000')).toEqual([]);
    expect(checkArithmetic('1.5 * 4 = 6')).toEqual([]);
    expect(checkArithmetic('Rp1.500.000 x 12 = 16.000.000')[0].detail).toMatch(/18.000.000/);
  });
  it('ignores times, dates and division by zero', () => {
    expect(checkArithmetic('Rapat jam 10:30 = setengah sebelas')).toEqual([]);
    expect(checkArithmetic('tanggal 2026-11-28 = hari Sabtu')).toEqual([]);
    expect(checkArithmetic('5 / 0 = 0')).toEqual([]);
  });
});

describe('self-check: claims, links, language', () => {
  it('flags first-person action claims only when no tool succeeded', () => {
    expect(checkActionClaim('Oke, saya sudah nyalakan lampu teras.', 0)).toHaveLength(1);
    expect(checkActionClaim('Lampu sudah saya matikan.', 0)).toHaveLength(1);
    expect(checkActionClaim("I've sent the email.", 0)).toHaveLength(1);
    expect(checkActionClaim('Oke, saya sudah nyalakan lampu teras.', 1)).toEqual([]);
    expect(checkActionClaim('Kamu sudah kirim emailnya? Bagus.', 0)).toEqual([]);
    expect(checkActionClaim('Saya bisa bantu menyalakan lampu kalau ABUD Home tersambung.', 0)).toEqual([]);
  });
  it('flags links that did not come from the user or a tool result', () => {
    expect(checkLinks('Baca di https://contoh.id/artikel-palsu.', 'apa itu X?')).toHaveLength(1);
    expect(checkLinks('Sumber: https://kemkes.go.id/a/b', 'ringkas ini', '{"url":"https://kemkes.go.id/a/b"}')).toEqual([]);
    expect(checkLinks('Lihat https://github.com/x/y/issues', 'cek https://github.com/x/y')).toEqual([]);
  });
  it('flags an English answer to an Indonesian question, unless English was asked', () => {
    const en = 'The main reason is that the process of photosynthesis converts light energy into chemical energy, which is stored in glucose and can be used by the plant for growth and other functions that are important.';
    expect(checkLanguage('tolong jelaskan bagaimana cara fotosintesis bekerja', en)).toHaveLength(1);
    expect(checkLanguage('jelaskan fotosintesis dalam bahasa inggris', en)).toEqual([]);
    expect(checkLanguage('explain how photosynthesis works for the class', en)).toEqual([]);
  });
  it('combines findings into one visible note and leaves clean answers untouched', () => {
    const r = reviewAnswer({ question: 'berapa 7 x 8?', answer: '7 x 8 = 54. Saya sudah simpan ke catatan.', toolsSucceeded: 0 });
    expect(r.issues.map((i) => i.kind)).toEqual(['arithmetic', 'action_claim']);
    expect(r.note).toMatch(/Koreksi ABUD/);
    expect(reviewAnswer({ question: 'berapa 7 x 8?', answer: '7 x 8 = 56.', toolsSucceeded: 0 })).toEqual({ issues: [], note: '' });
  });
});
