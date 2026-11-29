/**
 * Professional documents (roadmap P2.6): after ABUD writes a document, check the file really is one
 * before saying "done": it exists, is not empty, and starts with the signature of its format
 * (Office files are ZIP containers, PDF starts with %PDF). The check reads only the first bytes.
 */
export type DocCheck = { ok: true; format: string; bytes: number } | { ok: false; reason: string };
const ZIP = [0x50, 0x4b, 0x03, 0x04];
export function verifyDocumentBytes(name: string, bytes: number, head: Uint8Array): DocCheck {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase();
  if (!bytes) return { ok: false, reason: 'file kosong' };
  const starts = (sig: number[]) => sig.every((b, i) => head[i] === b);
  if (['docx', 'pptx', 'xlsx'].includes(ext)) return starts(ZIP) ? { ok: true, format: ext, bytes } : { ok: false, reason: `bukan file ${ext.toUpperCase()} yang valid` };
  if (ext === 'pdf') return starts([0x25, 0x50, 0x44, 0x46]) ? { ok: true, format: 'pdf', bytes } : { ok: false, reason: 'bukan file PDF yang valid' };
  if (['md', 'txt', 'csv', 'html', 'json'].includes(ext)) return head.includes(0) ? { ok: false, reason: 'berisi data biner' } : { ok: true, format: ext, bytes };
  return { ok: true, format: ext || 'unknown', bytes };
}
