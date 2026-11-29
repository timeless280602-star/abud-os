import { describe, expect, it } from 'vitest';
import { verifyDocumentBytes } from '../shared/document-verify';
const b = (...x: number[]) => new Uint8Array([...x, 0, 0, 0, 0]);
describe('document verification', () => {
  it('accepts real signatures', () => {
    expect(verifyDocumentBytes('a.docx', 900, b(0x50, 0x4b, 3, 4))).toEqual({ ok: true, format: 'docx', bytes: 900 });
    expect(verifyDocumentBytes('a.PDF', 10, b(0x25, 0x50, 0x44, 0x46))).toMatchObject({ ok: true, format: 'pdf' });
    expect(verifyDocumentBytes('a.md', 5, new TextEncoder().encode('# hi\n'))).toMatchObject({ ok: true });
  });
  it('rejects empty, wrong signature, binary text', () => {
    expect(verifyDocumentBytes('a.pptx', 0, b())).toEqual({ ok: false, reason: 'file kosong' });
    expect(verifyDocumentBytes('a.xlsx', 20, new TextEncoder().encode('<html>oops'))).toMatchObject({ ok: false });
    expect(verifyDocumentBytes('a.pdf', 20, b(0x50, 0x4b))).toMatchObject({ ok: false });
    expect(verifyDocumentBytes('a.txt', 20, b(0x41))).toMatchObject({ ok: false, reason: 'berisi data biner' });
  });
});
