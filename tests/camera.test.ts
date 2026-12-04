import { describe, expect, it } from 'vitest';
import { cameraPrompt, decodeFrame, mergeOcrLines, cameraResult } from '../shared/camera';

const png = (n = 200) => { const b = new Uint8Array(n); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); return 'data:image/png;base64,' + Buffer.from(b).toString('base64'); };
describe('camera (VIS-07)', () => {
  it('accepts only PNG frames within the size limit', () => {
    expect(decodeFrame(png()).length).toBe(200);
    expect(() => decodeFrame('data:image/png;base64,' + Buffer.from('hello world, not a png at all '.repeat(5)).toString('base64'))).toThrow();
    expect(() => decodeFrame('not base64!!')).toThrow();
  });
  it('prompts never ask to identify people and include the owner question', () => {
    expect(cameraPrompt('describe', 'ini obat apa?', 1)).toMatch(/identitas.*ini obat apa\?/s);
    expect(cameraPrompt('watch', '', 3)).toContain('3 bingkai');
    expect(cameraPrompt('read', '', 1)).toContain('jangan menebak');
  });
  it('merges OCR lines across frames once each and says the photo was not kept', () => {
    expect(mergeOcrLines([['Total  Rp 50.000', 'Terima kasih'], ['total rp 50.000', 'PPN 11%']])).toEqual(['Total Rp 50.000', 'Terima kasih', 'PPN 11%']);
    const r = cameraResult({ engine: 'ocr', text: '', frames: 1 });
    expect(r).toContain('Tidak ada tulisan');
    expect(r).toContain('tidak disimpan');
    expect(cameraResult({ engine: 'vision', model: 'qwen2.5vl', text: 'Sebuah gelas', frames: 1 })).toContain('qwen2.5vl');
  });
});
