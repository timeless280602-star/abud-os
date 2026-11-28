/**
 * Writing briefs: when the user asks ABUD to write an article, blog post, opinion piece, news story,
 * caption or press release, add a structure the model should follow. Style guidance only.
 */
import { readEmotion, emotionGuidance } from './emotion';

export type WritingKind = 'artikel' | 'opini' | 'berita' | 'caption' | 'rilis' | 'esai';
export function writingKind(raw: string): WritingKind | undefined {
  const t = raw.toLowerCase();
  if (!/\b(?:tulis(?:kan|in)?|buat(?:kan|in)?|bikin(?:in)?|susun(?:kan)?|karang|write|draft)\b/.test(t)) return undefined;
  if (/\b(?:caption|takarir|postingan|post (?:ig|instagram|linkedin|tiktok))\b/.test(t)) return 'caption';
  if (/\b(?:press release|siaran pers|rilis pers)\b/.test(t)) return 'rilis';
  if (/\b(?:berita|news)\b/.test(t)) return 'berita';
  if (/\b(?:opini|op-?ed|kolom)\b/.test(t)) return 'opini';
  if (/\b(?:esai|essay|makalah)\b/.test(t)) return 'esai';
  if (/\b(?:artikel|blog|tulisan|konten seo|article)\b/.test(t)) return 'artikel';
  return undefined;
}
const BRIEF: Record<WritingKind, string> = {
  artikel: 'Struktur artikel: judul yang jelas dan spesifik, paragraf pembuka yang langsung menjawab "kenapa ini penting", 3 sampai 6 subjudul (##) dengan paragraf pendek, contoh konkret, lalu penutup dengan inti atau langkah berikutnya. Panjang mengikuti permintaan; bila tidak disebut, sekitar 600 sampai 900 kata.',
  opini: 'Struktur opini: satu argumen utama di paragraf pertama, 2 sampai 3 alasan dengan bukti, satu bantahan yang adil terhadap pandangan lain, lalu penutup yang tegas.',
  berita: 'Struktur berita: piramida terbalik (apa, siapa, kapan, di mana, mengapa, bagaimana di paragraf awal), kalimat netral, kutipan hanya bila diberikan pengguna.',
  caption: 'Struktur caption: kalimat pembuka yang menarik, isi singkat, ajakan bertindak, paling banyak 3 tagar relevan. Beri 2 sampai 3 versi bila pengguna tidak meminta satu.',
  rilis: 'Struktur siaran pers: judul, kota dan tanggal, paragraf inti, rincian, kutipan juru bicara hanya bila diberikan, boilerplate, dan kontak media sebagai [isi].',
  esai: 'Struktur esai: pendahuluan dengan tesis, pembahasan berurutan dengan argumen dan contoh, kesimpulan yang menjawab tesis.',
};

export function writingGuidance(raw: string): string {
  const k = writingKind(raw);
  if (!k) return '';
  return ` Permintaan menulis (${k}). ${BRIEF[k]} Pakai bahasa yang alami dan mudah dibaca. Jangan mengarang data, angka, kutipan, nama narasumber, atau sumber; bila butuh data yang tidak diberikan, tulis [perlu data: ...]. Bila diminta mengikuti gaya tertentu, ikuti gaya itu. Di akhir, tawarkan satu kalimat bahwa tulisan bisa disimpan sebagai dokumen atau dijadikan PPT.`;
}

/** All per-turn style hints (tone and writing) in one string; empty for ordinary turns. */
export function turnGuidance(text: string, mode: 'text' | 'voice' = 'text'): string {
  return emotionGuidance(readEmotion(text), mode) + (mode === 'voice' ? '' : writingGuidance(text));
}
