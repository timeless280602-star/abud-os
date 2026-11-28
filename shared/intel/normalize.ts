/**
 * ABUD language normalizer.
 *
 * Turns informal Indonesian (gw/gue/gua, lu/lo, -in suffix verbs, slang), common
 * speech-to-text errors and filler words into a canonical form that the intent
 * engine, reference resolver and router can reason about. The original text is
 * never discarded: callers keep `raw` for display, logging and model prompts.
 *
 * This is deterministic and on-device. It is a *pre-processing* step, not the
 * intelligence itself: semantic scoring happens in `intent.ts`.
 */

export type Register = 'informal' | 'formal' | 'english' | 'mixed';

export interface Normalized {
  raw: string;
  /** lowercase, punctuation-light canonical Indonesian/English text */
  text: string;
  /** tokens of `text` */
  tokens: string[];
  register: Register;
  /** true when the user addressed ABUD by name ("bud", "abud") */
  addressed: boolean;
  /** detected language bias */
  language: 'id' | 'en';
}

// Wake/address words, including frequent STT mishearings of "Bud" / "ABUD".
const ADDRESS = /^(?:(?:hey|hei|hai|halo|hallo|oi|woy|eh|ok|oke|okay)\s+)?(?:a\s?bud|abud|abut|ah bud|bud|but|bad|bat|bot|budd?y?)\b[\s,.!?:]*/i;

const FILLERS = new Set([
  'dong', 'deh', 'sih', 'nih', 'tuh', 'ya', 'yah', 'yak', 'kok', 'lah', 'kan', 'mah', 'loh', 'lho',
  'please', 'pls', 'plis', 'tolong', 'coba', 'cobain', 'nah', 'eh', 'hmm', 'umm', 'eee', 'anu', 'gitu', 'gini',
  'bentar', 'sebentar', 'sekarang', 'aja', 'saja',
]);

// Pronoun and slang canonicalisation. Keys are whole tokens.
const LEXICON: Record<string, string> = {
  gw: 'saya', gue: 'saya', gua: 'saya', ane: 'saya', aku: 'saya', sy: 'saya', aq: 'saya', w: 'saya',
  lu: 'kamu', lo: 'kamu', loe: 'kamu', elu: 'kamu', elo: 'kamu', km: 'kamu', kau: 'kamu', anda: 'kamu',
  gak: 'tidak', ga: 'tidak', nggak: 'tidak', ngga: 'tidak', enggak: 'tidak', engga: 'tidak', kagak: 'tidak', tdk: 'tidak', gk: 'tidak',
  udah: 'sudah', udh: 'sudah', dah: 'sudah', sdh: 'sudah',
  blm: 'belum', blom: 'belum',
  yg: 'yang', dgn: 'dengan', utk: 'untuk', buat: 'buat', sm: 'sama', krn: 'karena', karna: 'karena',
  tp: 'tapi', tapi: 'tapi', trs: 'terus', trus: 'terus', abis: 'habis', ntar: 'nanti', nnti: 'nanti',
  gimana: 'bagaimana', gmn: 'bagaimana', gmana: 'bagaimana', kenapa: 'kenapa', napa: 'kenapa', knp: 'kenapa',
  apaan: 'apa', apasih: 'apa', mana: 'mana', mn: 'mana',
  emel: 'email', imel: 'email', imil: 'email', email2: 'email', e_mail: 'email', mail: 'email', surel: 'email',
  jimel: 'gmail', 'g-mail': 'gmail',
  wa: 'whatsapp', yt: 'youtube',
  dok: 'dokumen', doc: 'dokumen', docs: 'docs',
  kalo: 'kalau', klo: 'kalau', kl: 'kalau',
  tuh: 'itu', tu: 'itu', ni: 'ini', nih: 'ini',
  bener: 'benar', bnr: 'benar', beneran: 'benar',
  pengen: 'ingin', pgn: 'ingin', mau: 'mau', mo: 'mau',
  kerjain: 'kerjakan', beresin: 'bereskan', bacain: 'bacakan', jelasin: 'jelaskan', ringkasin: 'ringkas', rangkumin: 'rangkum',
  bukain: 'bukakan', bikinin: 'buatkan', bikin: 'buat', cariin: 'carikan', kirimin: 'kirimkan', simpenin: 'simpan', simpen: 'simpan',
  cekin: 'cek', check: 'cek', liatin: 'lihat', liat: 'lihat', lihatin: 'lihat', tunjukin: 'tunjukkan', terjemahin: 'terjemahkan',
  lanjutin: 'lanjutkan', terusin: 'lanjutkan', ulangin: 'ulangi', benerin: 'perbaiki', betulin: 'perbaiki', ingetin: 'ingatkan', inget: 'ingat',
  tadi: 'tadi', barusan: 'tadi', td: 'tadi',
  pertama: 'pertama', pertamanya: 'pertama', kesatu: 'pertama',
};

// Phrase-level STT fixes applied before tokenisation.
const PHRASES: [RegExp, string][] = [
  [/\bg\s?mail\b/g, 'gmail'],
  [/\be[\s-]?mail\b/g, 'email'],
  [/\bwork\s?space\b/g, 'workspace'],
  [/\bgoogle\s+dok(?:s|umen)?\b/g, 'google docs'],
  [/\bgoogle\s+sheet\b/g, 'google sheets'],
  [/\bkalen?der\b/g, 'kalender'],
  [/\byang\s+ke\s?(\d+)\b/g, 'yang ke$1'],
  [/\bno\.?\s?(\d+)\b/g, 'nomor $1'],
  [/\bnmr\s?(\d+)\b/g, 'nomor $1'],
  [/\bsatu\s+per\s+satu\b/g, 'satu persatu'],
];

const EN_HINT = /\b(?:the|please|read|open|show|what|which|first|second|summarize|explain|email|my|is|are|can you|could you|save|this|that|it)\b/g;
const ID_HINT = /\b(?:yang|itu|ini|tadi|saya|kamu|tolong|baca|buka|apa|mana|dong|aja|sudah|belum|tidak|dari|ke|di|dan)\b/g;
const INFORMAL_HINT = /\b(?:gw|gue|gua|lu|lo|elu|gak|nggak|ga|udah|aja|dong|sih|nih|bacain|jelasin|kerjain|beresin|gimana|kalo)\b/;

export function normalize(raw: string): Normalized {
  const source = String(raw ?? '').normalize('NFKC').slice(0, 8000);
  let t = source.toLowerCase();
  const addressed = ADDRESS.test(t.trim());
  t = t.trim().replace(ADDRESS, '');
  for (const [re, rep] of PHRASES) t = t.replace(re, rep);
  // keep letters, digits, basic separators; collapse everything else
  t = t.replace(/[“”"'`]/g, '').replace(/[^\p{L}\p{N}:@./_\-\s?]/gu, ' ').replace(/\s+/g, ' ').trim();
  const rawTokens = t.split(' ').filter(Boolean);
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    const clean = tok.replace(/[?.]+$/, '');
    if (!clean) continue;
    if (FILLERS.has(clean) && rawTokens.length > 1) continue;
    tokens.push(LEXICON[clean] ?? stemInformal(clean));
  }
  const en = (source.toLowerCase().match(EN_HINT) ?? []).length;
  const id = (source.toLowerCase().match(ID_HINT) ?? []).length;
  const informal = INFORMAL_HINT.test(source.toLowerCase());
  const language: 'id' | 'en' = en > id ? 'en' : 'id';
  const register: Register = language === 'en' ? (id > 0 ? 'mixed' : 'english') : informal ? 'informal' : 'formal';
  return { raw: source, text: tokens.join(' '), tokens, register, addressed, language };
}

/** Jakarta-style "-in" verb suffix → formal "-kan" when it is a known verb root. */
function stemInformal(tok: string): string {
  if (tok.length > 5 && tok.endsWith('in') && !/(?:ingin|main|kemarin|mesin|lain|cermin|angin|dingin|yakin|miskin|musin|domain|plugin|admin|login|bulletin)$/.test(tok)) {
    const root = tok.slice(0, -2);
    if (/^(?:baca|jelas|kerja|beres|ringkas|rangkum|buka|cari|kirim|simpan|tunjuk|terjemah|lanjut|ulang|ingat|catat|atur|hapus|ganti|pilih|tutup|matikan|nyala|putar)/.test(root)) return root + 'kan';
  }
  return tok;
}

/** True when the token list contains any of the given words (canonical form). */
export function hasAny(n: Normalized | string[], words: readonly string[]): boolean {
  const tokens = Array.isArray(n) ? n : n.tokens;
  return words.some((w) => (w.includes(' ') ? tokens.join(' ').includes(w) : tokens.includes(w)));
}
