/**
 * Roadmap P1.2 step 2: free phrasing → one of ABUD's local commands, without a model.
 * "internet gue lemot banget nih" → "cek koneksi internet"; "gue mau fokus kerja, jangan diganggu" → "mode fokus".
 *
 * How it decides (deterministic, offline, works on a Mac without Ollama and in Ghost Mode):
 * 1. The sentence must be short, a single request, and not a question about how/what (that is chat, not a command).
 * 2. Each intent has a topic gate (a word that must be there) and a block list (words that flip the meaning).
 * 3. Among intents whose gates pass, character 3-gram similarity to hand-written example phrasings picks the best.
 *    It must clear a threshold and beat the runner-up by a margin; otherwise nothing is routed and chat goes on.
 * Only commands that read state or change a setting the owner can switch back are listed here. Nothing that deletes,
 * sends, buys or unlocks is ever reachable from free phrasing.
 */
import { normalizeCommand } from './colloquial';

export type FreeIntent = { id: string; command: string; score: number };
type Spec = { id: string; command: string; need: RegExp; also?: RegExp; block?: RegExp; examples: string[] };

/** A request to switch now, not a remark: "mau/lagi/mulai/saatnya/jangan ganggu …". */
const WANT = /\b(?:mau|ingin|pengen|lagi|sedang|akan|bentar|sebentar|mulai|saat|waktu|dulu|sekarang|jangan|tolong|butuh|ada)\b/;
/** "tadi/kemarin" describes the past, so it never switches a mode now. */
const PAST = /\b(?:tadi|kemarin|semalam|minggu\s+lalu)\b/;
/** A state the owner wants checked: up/down/safe/normal… */
const STATUS = /\b(?:aman|down|hidup|idup|jalan|mati|diakses|akses|status|cek|up|kabar|nyala|error|eror|normal|nyambung|bermasalah|ok|oke|online)\b/;
const NET = /\b(?:internet|internetan|inet|wifi|wi-fi|koneksi|jaringan|sinyal|ping|lag|ngelag|nge-?lag|lemot|lelet|putus-putus|router|modem|gateway|online|nyambung|konek)\b/;
const SPECS: Spec[] = [
  { id: 'net-internet', command: 'cek koneksi internet', need: NET, also: /\b(?:lemot|lambat|lelet|lag|ngelag|nge-?lag|putus|putus-putus|jelek|error|eror|bermasalah|gangguan|mati|down|cek|tes|test|aman|stabil|tinggi|nyambung|online|ok|oke|bisa|check)\b/, block: /\b(?:router|modem|gateway)\b|\b(?:matikan|putuskan|jangan\s+(?:pakai|konek)|offline|tanpa\s+internet|mode\s+hantu|beli|paket|kuota|harga|provider\s+apa)\b/, examples: [
    'internet saya lemot', 'internet lemot banget', 'kok internet lambat', 'wifi saya lemot', 'koneksi saya jelek', 'internetnya putus-putus',
    'cek internet', 'cek koneksi', 'tes koneksi internet', 'internet saya aman tidak', 'koneksi internet stabil tidak', 'ping saya tinggi',
    'game saya ngelag terus', 'lag parah', 'sinyal wifi jelek', 'wifi lelet', 'kenapa internet lambat', 'internet kenapa lambat', 'jaringan saya bermasalah', 'jaringan lagi error', 'internet lagi gangguan', 'internet mati ya', 'saya bisa online tidak', 'is my internet ok', 'check my connection',
  ] },
  { id: 'net-local', command: 'cek gateway', also: STATUS, need: /\b(?:router|modem|gateway|wifi\s+rumah|jaringan\s+(?:rumah|lokal))\b/, block: /\b(?:beli|harga|restart|reset|ganti\s+password|password|setting)\b/, examples: [
    'router saya nyambung tidak', 'cek router', 'cek koneksi ke router', 'modem saya normal tidak', 'wifi rumah aman tidak', 'jaringan rumah bermasalah', 'cek modem',
  ] },
  { id: 'apps-list', command: 'cek aplikasi terpasang', need: /\b(?:aplikasi|app|apps|program)\b/, also: /\b(?:terpasang|terinstal|terinstall|keinstal|keinstall|installed|ada\s+di\s+(?:laptop|pc|mac|komputer)|di\s+(?:laptop|pc|mac|komputer)\s+saya)\b/, block: /\b(?:buka|jalankan|hapus|uninstall|install|instal|pasang|download|unduh|terbuka|kebuka|jendela|bagus|rekomendasi|terbaik)\b/, examples: [
    'aplikasi apa saja yang terpasang', 'aplikasi apa saja yang ada di laptop', 'app apa saja yang terinstall', 'cek aplikasi terpasang', 'daftar aplikasi di pc saya', 'program apa saja yang terpasang', 'what apps are installed',
  ] },
  { id: 'window-list', command: 'daftar jendela', need: /\b(?:jendela|window|windows|kebuka|terbuka|lagi\s+(?:dibuka|buka))\b/, block: /\b(?:tutup|close|klik|ketik|hapus|kirim|pintu|rumah|kamar)\b|\bwindows\s+(?:\d|update|apa)\b/, examples: [
    'jendela apa saja yang terbuka', 'aplikasi apa yang lagi kebuka', 'apa saja yang lagi kebuka', 'lihat jendela yang terbuka', 'window apa saja yang open', 'list open windows',
  ] },
  { id: 'site-status', command: 'status situs', also: STATUS, need: /\b(?:situs|website|web|server|site|vps)\b/, block: /\b(?:pantau|awasi|tambah|hapus|bikin|buat|beli|sewa|hosting\s+murah|harga|cara)\b/, examples: [
    'situs saya aman tidak', 'website saya down tidak', 'server saya hidup tidak', 'cek status website', 'web masih jalan', 'website masih jalan tidak', 'gimana kabar server saya', 'is my site up',
  ] },
  { id: 'mode-status', command: 'mode apa sekarang', need: /\bmode\b/, block: /\b(?:hantu|ghost|offline|rapat|fokus|game|normal|pesawat|gelap|dark)\b/, examples: [
    'sekarang mode apa', 'lagi pakai mode apa', 'abud lagi di mode apa', 'mode yang aktif apa',
  ] },
  { id: 'mode-fokus', command: 'mode fokus', need: /\b(?:fokus|focus|konsentrasi|deep\s*work|ganggu|diganggu)\b/, also: WANT, block: /\b(?:selesai|sudah|keluar|matikan|normal|tidak\s+(?:mau|perlu)\s+fokus|cara|tips|gimana|bagaimana|susah)\b/, examples: [
    'saya mau fokus kerja', 'saya mau konsentrasi', 'jangan ganggu saya dulu', 'saya butuh fokus', 'saatnya deep work', 'saya mau kerja tanpa gangguan', 'tolong jangan diganggu',
  ] },
  { id: 'mode-game', command: 'mode game', also: WANT, need: /\b(?:game|gaming|mabar|ngegame|rank|push\s+rank|valorant|dota|mobile\s+legends|ml|pubg|genshin|fortnite|minecraft)\b/, block: /\b(?:selesai|sudah|kelar|beres|udahan|sudahan|keluar|matikan|normal|download|apa\s+game)\b/, examples: [
    'saya mau main game', 'saya mau mabar', 'saatnya ngegame', 'mau main valorant', 'mau main dota', 'gaming dulu', 'mau push rank',
  ] },
  { id: 'mode-rapat', command: 'mode rapat', also: WANT, need: /\b(?:rapat|zoom|gmeet|google\s+meet|teams|call|presentasi|vicon)\b/, block: /\b(?:selesai|sudah|keluar|matikan|normal|jadwal|jam\s+berapa|kapan|besok|catat|notulen|ringkas|buat|bikin|undang)\b/, examples: [
    'saya mau masuk zoom', 'saya lagi di zoom', 'saya mau presentasi', 'mau call sama klien', 'ada call sekarang', 'saya lagi di google meet', 'saya mau rapat sekarang',
  ] },
  { id: 'mode-normal', command: 'mode normal', need: /\b(?:selesai|beres|kelar|udahan|sudahan|normal|biasa)\b/, block: /\b(?:belum|tugas|pekerjaan|download|unduh|install|tes|tidak\s+normal|aneh)\b/, examples: [
    'rapat sudah kelar', 'saya sudah selesai main game', 'fokusnya sudah beres', 'udahan gamingnya', 'balikin seperti biasa', 'kembalikan normal', 'zoom sudah selesai',
  ] },
  { id: 'ghost-status', command: 'status mode hantu', need: /\b(?:hantu|ghost|offline)\b/, block: /\b(?:matikan|nyalakan|aktifkan|masuk|keluar|film|cerita|serem|seram)\b/, examples: [
    'mode hantu nyala tidak', 'abud lagi offline tidak', 'ghost mode aktif tidak', 'apakah mode hantu aktif',
  ] },
  { id: 'replay-list', command: 'daftar perintah', need: /\bperintah\b/, also: /\b(?:tersimpan|simpan|disimpan|disimpen|rekaman|rekam|direkam)\b/, block: /\b(?:jalankan|hapus|simpan\s+(?:sebagai|jadi|ini|yang\s+tadi)|buat|baru|contoh|cara|apa\s+saja\s+yang\s+bisa)\b/, examples: [
    'perintah tersimpan saya apa saja', 'lihat perintah yang sudah disimpan', 'perintah rekaman saya', 'tunjukkan perintah tersimpan', 'perintah yang saya simpan apa saja',
  ] },
  { id: 'black-box', command: 'kotak hitam', need: /\b(?:lakukan|kerjakan|jalankan|tindakan|aksi|ngapain|ngapain\s+saja|riwayat|log)\b/, block: /\b(?:chat|percakapan|browser|browsing|download|hapus|saya\s+lakukan|harus|bisa|akan|nanti|besok)\b/, examples: [
    'abud tadi ngapain saja', 'tindakan apa saja yang sudah abud jalankan', 'riwayat tindakan abud', 'apa yang tadi kamu kerjakan di pc', 'log aksi abud hari ini',
  ] },
];

/** Not commands: how-to, definitions, hypotheticals, examples, chains of several requests. */
const NOT_COMMAND = /\b(?:cara(?:nya)?|gimana\s+cara|bagaimana\s+cara|apa\s+itu|apa\s+arti|artinya|jelaskan|terangkan|maksudnya|misal(?:nya)?|contoh(?:nya)?|andai(?:kan)?|seandainya|kalau\s+(?:nanti|misal|seandainya)|teori|sejarah|tips|siapa|penemu|ditemukan|fungsi|fungsinya|buat\s+apa|untuk\s+apa|itu\s+apa|itu\s+gimana|bagus|terbaik|rekomendasi|rekomendasiin|recommend|murah|mahal|harga|suka|how\s+to|what\s+is|explain)\b/;
const CHAIN = /\b(?:lalu|terus\s+(?:buka|kirim|hapus|ketik|klik)|kemudian|habis\s+itu|abis\s+itu|setelah\s+itu|and\s+then)\b/;

function prep(raw: string): string {
  return normalizeCommand(raw).toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim()
    // "internetnya", "webnya", "rapatnya" → the base word, so the topic gates see it.
    .replace(/\b(\p{L}{3,}?)nya\b/gu, '$1');
}
function grams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of s.split(' ')) {
    const p = ` ${w} `;
    for (let i = 0; i + 3 <= p.length; i++) { const g = p.slice(i, i + 3); m.set(g, (m.get(g) ?? 0) + 1); }
  }
  return m;
}
function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0, na = 0, nb = 0;
  for (const [, v] of a) na += v * v;
  for (const [, v] of b) nb += v * v;
  for (const [k, v] of a) { const w = b.get(k); if (w) dot += v * w; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
const INDEX = SPECS.map((s) => ({ ...s, vectors: s.examples.map((e) => grams(prep(e))) }));
export const THRESHOLD = 0.42;
export const MARGIN = 0.06;

/** Best local command for a free sentence, or undefined when unsure (then ABUD just chats as before). */
export function freeIntent(raw: string): FreeIntent | undefined {
  const text = String(raw ?? '');
  if (!text.trim() || text.length > 140 || /^\s*\//.test(text) || /[\r\n]/.test(text) || /https?:|www\.|\.(?:com|id|net|org|io|co)\b/i.test(text)) return;
  const t = prep(text);
  if (!t || t.split(' ').length > 18 || NOT_COMMAND.test(t) || CHAIN.test(t)) return;
  const v = grams(t);
  const scored = INDEX.filter((s) => s.need.test(t) && (!s.also || s.also.test(t)) && !s.block?.test(t) && !(s.also === WANT && PAST.test(t)))
    .map((s) => ({ id: s.id, command: s.command, score: Math.max(...s.vectors.map((e) => cosine(v, e))) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || best.score < THRESHOLD) return;
  if (scored[1] && best.score - scored[1].score < MARGIN) return;
  return { id: best.id, command: best.command, score: Math.round(best.score * 1000) / 1000 };
}
export const FREE_INTENT_IDS = SPECS.map((s) => s.id);
