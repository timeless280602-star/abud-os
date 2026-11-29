/**
 * Roadmap P1.2 (first step): everyday Indonesian chat phrasing → the canonical form ABUD's local command
 * parsers understand. "tolong jalanin perintah belanja dong" → "jalankan perintah belanja". Deterministic and
 * local (no model). Case is kept, so values the owner typed survive. Only command matching uses it; the
 * original text is still what the AI and history see.
 */
/** Whole-word replacements only (a name like "aku-pagi" stays as it is). */
const SLANG: Record<string, string> = {
  simpen: 'simpan', simpenin: 'simpan', jalanin: 'jalankan', ulangin: 'ulangi', hapusin: 'hapus', apusin: 'hapus',
  nyalain: 'nyalakan', idupin: 'nyalakan', hidupin: 'nyalakan', matiin: 'matikan', buatin: 'buatkan', bikinin: 'buatkan', bikin: 'buat',
  pasangin: 'pasang', pantauin: 'pantau', awasin: 'awasi', cekin: 'cek', bukain: 'buka', putusin: 'putuskan',
  udah: 'sudah', dah: 'sudah', gak: 'tidak', nggak: 'tidak', ngga: 'tidak', ga: 'tidak', enggak: 'tidak', engga: 'tidak',
  gw: 'saya', gua: 'saya', gue: 'saya', aku: 'saya', ak: 'saya', aja: 'saja', kalo: 'kalau', pake: 'pakai', make: 'pakai',
  barusan: 'tadi', meeting: 'rapat', apa2: 'apa', apaan: 'apa',
};
const LEAD = /^(?:(?:hey|hai|halo|oi)\s+)?(?:(?:abud|bud)[,\s]+)?(?:(?:tolong|coba|please|plis|dong)\s+)*/i;
const TAIL = /(?:\s+(?:dong|ya|yah|yak|nih|deh|sih|dulu|sekarang|abud|bud|lah|please|plis|kak|bos|aja|saja))+$/i;

export function normalizeCommand(raw: string): string {
  let t = String(raw ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  t = t.replace(/[.!?…]+$/g, '').trim();
  t = t.split(' ').map((w) => SLANG[w.toLowerCase()] ?? w).join(' ');
  let prev = '';
  while (prev !== t) { prev = t; t = t.replace(LEAD, '').replace(TAIL, '').replace(/[.!?,]+$/g, '').trim(); }
  return t;
}
