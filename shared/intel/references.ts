/**
 * Contextual reference resolution.
 *
 * Resolves phrases such as "yang pertama", "email kedua", "nomor 3", "yang terakhir",
 * "yang dari Budi", "yang tentang invoice", "itu", "laporan tadi" against the items
 * of a real context entry. It never invents an item: when a reference cannot be
 * resolved unambiguously the result says so and lists candidates.
 */
import type { ContextEntry, ContextItem } from './context-hub';
import { normalize, type Normalized } from './normalize';

export type Reference =
  | { kind: 'ordinal'; index: number }          // 1-based
  | { kind: 'last' }
  | { kind: 'all' }
  | { kind: 'match'; needle: string; field: 'from' | 'about' }
  | { kind: 'deictic' };                         // "itu", "tadi", "hasilnya"

export type Resolution =
  | { ok: true; item: ContextItem; entry: ContextEntry; reference: Reference }
  | { ok: true; items: ContextItem[]; entry: ContextEntry; reference: Reference }
  | { ok: false; reason: 'none' | 'out-of-range' | 'ambiguous' | 'no-items'; candidates?: ContextItem[]; entry?: ContextEntry };

const ORDINAL_WORDS: Record<string, number> = {
  pertama: 1, satu: 1, kesatu: 1, first: 1, one: 1, '1st': 1,
  kedua: 2, dua: 2, second: 2, two: 2, '2nd': 2,
  ketiga: 3, tiga: 3, third: 3, three: 3, '3rd': 3,
  keempat: 4, empat: 4, fourth: 4, four: 4, '4th': 4,
  kelima: 5, lima: 5, fifth: 5, five: 5, '5th': 5,
  keenam: 6, enam: 6, sixth: 6, six: 6,
  ketujuh: 7, tujuh: 7, seventh: 7, seven: 7,
  kedelapan: 8, delapan: 8, eighth: 8,
  kesembilan: 9, sembilan: 9, ninth: 9,
  kesepuluh: 10, sepuluh: 10, tenth: 10,
};

/** Extract the referring expression from an utterance. */
export function parseReference(input: string | Normalized): Reference | undefined {
  const n = typeof input === 'string' ? normalize(input) : input;
  const t = ' ' + n.text + ' ';
  // explicit numerals: "nomor 2", "yang ke2", "#2", "email 3"
  let m = /\b(?:nomor|no|number|#|yang ke|ke-?|item|email|pesan|hasil|poin|point|baris)\s?(\d{1,2})\b/.exec(t);
  if (m) return { kind: 'ordinal', index: Number(m[1]) };
  m = /\byang ke(\d{1,2})\b/.exec(t);
  if (m) return { kind: 'ordinal', index: Number(m[1]) };
  // ordinal words with a referring head: "yang pertama", "email kedua", "the first one"
  for (const [word, index] of Object.entries(ORDINAL_WORDS)) {
    const re = new RegExp(`\\b(?:yang|email|pesan|item|hasil|nomor|the|poin|artikel|sumber|file|dokumen|acara|event|agenda|tugas)\\s+(?:paling\\s+)?${word}\\b|\\b${word}\\s+(?:one|email|item|result)\\b|\\b(?:paling )?${word}nya\\b`);
    if (re.test(t)) return { kind: 'ordinal', index };
  }
  // Ordinal-only words that are unambiguous on their own (pertama/kedua/... and English ordinals).
  for (const [word, index] of Object.entries(ORDINAL_WORDS)) {
    if (/^(?:ke|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|pertama)/.test(word) && new RegExp(`\\b${word}\\b`).test(t)) return { kind: 'ordinal', index };
  }
  if (/\b(?:yang )?(?:terakhir|paling bawah|paling akhir|last one|the last)\b/.test(t)) return { kind: 'last' };
  if (/\b(?:semua(?:nya)?|seluruh(?:nya)?|all of them|everything|satu persatu)\b/.test(t)) return { kind: 'all' };
  m = /\b(?:yang )?dari\s+([\p{L}\p{N}@._-]{2,40}(?:\s+[\p{L}]{2,20})?)/u.exec(t);
  if (m && !/^(?:hasil|email|tadi|workspace|panel|laporan|situ|sini|sana)\b/.test(m[1])) return { kind: 'match', needle: m[1].trim(), field: 'from' };
  m = /\b(?:yang )?(?:tentang|soal|mengenai|perihal|about|regarding)\s+([\p{L}\p{N}@._ -]{2,60})/u.exec(t);
  if (m) return { kind: 'match', needle: m[1].trim(), field: 'about' };
  if (/\b(?:itu|tadi|tersebut|hasilnya|isinya|laporannya|emailnya|that|this|it)\b/.test(t)) return { kind: 'deictic' };
  return undefined;
}

export function resolveReference(entry: ContextEntry | undefined, ref: Reference | undefined): Resolution {
  if (!entry) return { ok: false, reason: 'none' };
  if (!ref) return { ok: false, reason: 'none', entry };
  const items = entry.items;
  if (ref.kind === 'deictic' || ref.kind === 'all') {
    if (ref.kind === 'deictic' && items.length === 1) return { ok: true, item: items[0], entry, reference: ref };
    return { ok: true, items, entry, reference: ref };
  }
  if (!items.length) return { ok: false, reason: 'no-items', entry };
  if (ref.kind === 'ordinal') {
    const item = items.find((x) => x.ordinal === ref.index);
    return item ? { ok: true, item, entry, reference: ref } : { ok: false, reason: 'out-of-range', entry, candidates: items };
  }
  if (ref.kind === 'last') return { ok: true, item: items[items.length - 1], entry, reference: ref };
  const needle = fold(ref.needle);
  const scored = items.map((it) => {
    const hay = fold(ref.field === 'from' ? (it.subtitle ?? '') + ' ' + String(it.meta?.from ?? '') : it.title + ' ' + (it.snippet ?? ''));
    const words = needle.split(' ').filter((w) => w.length > 1);
    const hit = words.filter((w) => hay.includes(w)).length;
    return { it, score: words.length ? hit / words.length : 0 };
  }).filter((x) => x.score >= 0.5).sort((a, b) => b.score - a.score);
  if (!scored.length) return { ok: false, reason: 'none', entry, candidates: items };
  if (scored.length > 1 && scored[0].score === scored[1].score) return { ok: false, reason: 'ambiguous', entry, candidates: scored.map((x) => x.it) };
  return { ok: true, item: scored[0].it, entry, reference: ref };
}

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}@. ]/gu, ' ').replace(/\s+/g, ' ').trim();
