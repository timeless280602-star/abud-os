/**
 * Project workspace commands (roadmap P1.4: "Abud, lanjutkan proyek yang kemarin").
 * Explicit phrasing only; anything unclear stays ordinary chat.
 */
export type ProjectCommand =
  | { kind: 'start'; name: string }
  | { kind: 'resume'; query?: string }
  | { kind: 'status' }
  | { kind: 'list' }
  | { kind: 'decision'; text: string }
  | { kind: 'next'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'checkpoint'; text?: string }
  | { kind: 'done-next'; text: string }
  | { kind: 'finish'; query?: string }
  | { kind: 'leave' }
  | { kind: 'search'; query: string };

const P = String.raw`(?:proyek|project|projek)`;
const tidy = (s: string) => s.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i, '').replace(/[.!?]+$/, '').replace(/\s+(?:dong|ya|yah|deh|sih|please|pls)$/i, '').trim();
const name = (s: string) => s.trim().replace(/^["“'«]|["”'»]$/g, '').replace(/^(?:bernama|namanya|dengan nama|called|named)\s+/i, '').trim();

export function projectCommand(raw: string): ProjectCommand | undefined {
  const t = tidy(String(raw ?? ''));
  if (!t || t.length > 400 || /\n/.test(t)) return undefined;
  let m: RegExpExecArray | null;
  if ((m = new RegExp(String.raw`^(?:tolong\s+)?(?:mulai(?:in|kan)?|bikin(?:in)?|buat(?:kan)?|start|create|new)\s+(?:${P}\s+baru|${P}|new ${P})\s*[:\-]?\s*(.{2,80})$`, 'i').exec(t))) return { kind: 'start', name: name(m[1]) };
  if ((m = new RegExp(String.raw`^(?:ayo\s+|yuk\s+|tolong\s+)?(?:lanjut(?:kan|in)?|terusin|teruskan|continue|resume|buka lagi)\s+${P}(?:\s+(?:yang\s+)?(?:kemarin|tadi|terakhir|sebelumnya|last|yesterday))?(?:\s+(.{2,80}))?$`, 'i').exec(t))) {
    const q = m[1] ? name(m[1]) : undefined; return { kind: 'resume', ...(q && !/^(?:kemarin|tadi|terakhir|yang kemarin|sebelumnya)$/i.test(q) ? { query: q } : {}) };
  }
  if (new RegExp(String.raw`^(?:kita\s+)?(?:lagi\s+)?(?:ngerjain|mengerjakan|kerja(?:in)?)\s+apa(?:\s+(?:aja|sekarang|kemarin))?$|^${P}\s+(?:aktif|sekarang|saat ini)(?:\s+apa)?$|^(?:status|progres|progress)\s+${P}(?:\s+(?:aktif|ini|sekarang))?$|^(?:sampai|sampe)\s+mana\s+${P}(?:nya)?$`, 'i').test(t)) return { kind: 'status' };
  if (new RegExp(String.raw`^(?:daftar|list|lihat|tampilkan)\s+(?:semua\s+)?${P}(?:\s+(?:aku|gue|saya|ku))?$|^${P}\s+(?:apa\s+aja|apa saja)(?:\s+yang\s+ada)?$`, 'i').test(t)) return { kind: 'list' };
  if ((m = /^(?:catat\s+)?(?:keputusan|decision|kita putuskan|diputuskan)\s*[:\-]\s*(.{2,600})$/i.exec(t))) return { kind: 'decision', text: m[1].trim() };
  if ((m = /^(?:langkah\s+(?:berikut(?:nya)?|selanjutnya)|next(?:\s+action|\s+step)?|to-?do|todo)\s*[:\-]\s*(.{2,600})$/i.exec(t))) return { kind: 'next', text: m[1].trim() };
  if ((m = new RegExp(String.raw`^(?:catat(?:an)?\s+(?:ke\s+)?${P}|${P}\s+note|note\s+(?:to\s+)?${P})\s*[:\-]\s*(.{2,600})$`, 'i').exec(t))) return { kind: 'note', text: m[1].trim() };
  if ((m = /^(?:simpan\s+)?(?:checkpoint|titik simpan)(?:\s*[:\-]\s*(.{2,600}))?$/i.exec(t))) return { kind: 'checkpoint', ...(m[1] ? { text: m[1].trim() } : {}) };
  if ((m = /^(?:(?:tandai\s+)?(?:selesai|beres|done)\s*[:\-]\s*|(?:udah|sudah)\s+(?:beres|selesai)\s+)(.{2,200})$/i.exec(t))) return { kind: 'done-next', text: m[1].trim() };
  if ((m = new RegExp(String.raw`^(?:tutup|selesaikan|arsipkan|finish|close)\s+${P}(?:\s+(.{2,80}))?$`, 'i').exec(t))) return { kind: 'finish', ...(m[1] && !/^(?:ini|aktif)$/i.test(m[1].trim()) ? { query: name(m[1]) } : {}) };
  if (new RegExp(String.raw`^(?:keluar\s+dari|lepas(?:kan)?|stop)\s+${P}(?:\s+(?:ini|aktif))?$`, 'i').test(t)) return { kind: 'leave' };
  if ((m = new RegExp(String.raw`^(?:cari(?:in)?|search)\s+(?:di\s+)?(?:catatan\s+)?${P}\s+(.{2,120})$`, 'i').exec(t))) return { kind: 'search', query: m[1].trim() };
  return undefined;
}
