/**
 * Emotional and humour awareness for one user turn, deterministic and local.
 * Reads Indonesian (incl. slang), English and emoji cues, then gives the model a short tone hint.
 * It never claims ABUD has feelings, never diagnoses, and never changes permissions or routing.
 */
export type Mood = 'netral' | 'senang' | 'sedih' | 'marah' | 'cemas' | 'lelah' | 'bingung' | 'krisis';
export interface EmotionRead {
  mood: Mood;
  /** 0 = none, 1 = light, 2 = clear, 3 = strong. */
  intensity: 0 | 1 | 2 | 3;
  joking: boolean;
  sarcasm: boolean;
  /** The user wants comfort or to vent rather than a solution. */
  venting: boolean;
  cues: string[];
}

const LEX: [Exclude<Mood, 'netral' | 'krisis'>, RegExp][] = [
  ['senang', /\b(?:senang|seneng|bahagia|happy|mantap|mantul|asik|asyik|yes+|yay|alhamdulillah|berhasil|lulus|diterima|keren|gokil|seru|lega|excited|bangga)\b|[😄😁😊🥳🎉😍🤩]/giu],
  ['sedih', /\b(?:sedih|sedih banget|nangis|menangis|galau|kecewa|patah hati|kangen|rindu|kesepian|sendirian|hampa|down|sad|ditolak|gagal lagi|putus)\b|[😢😭💔😞😔]/giu],
  ['marah', /\b(?:marah|kesel|kesal|sebel|sebal|bete|jengkel|muak|emosi|bangsat|anjing|sialan|brengsek|kampret|angry|annoying|nyebelin|ngeselin)\b|[😡🤬😠]/giu],
  ['cemas', /\b(?:cemas|khawatir|takut|panik|deg-?degan|gugup|nervous|anxious|overthinking|was-?was|insecure|stres|stress|tertekan)\b|[😰😨😟]/giu],
  ['lelah', /\b(?:capek|capai|cape|lelah|letih|ngantuk|burnout|burn out|kelelahan|tepar|mumet|pusing|lembur|begadang|exhausted|tired)\b|[😩😫🥱]/giu],
  ['bingung', /\b(?:bingung|ga ngerti|gak ngerti|nggak ngerti|ndak paham|tidak paham|gak paham|confused|bingung banget|lost)\b|[😕🤔😵]/giu],
];
/** Phrases that need a careful, human-first answer. Kept narrow on purpose. */
const CRISIS = /\b(?:bunuh diri|mau mati|ingin mati|pengen mati|pengin mati|akhiri hidup|mengakhiri hidup|gak mau hidup|nggak mau hidup lagi|tidak ingin hidup|nyakitin diri|menyakiti diri|self[- ]?harm|kill myself|suicid\w*|end my life)\b/i;
const LAUGH = /\b(?:w+k+w+[kw]*|wk(?:wk)+|ha(?:ha)+|he(?:he)+|hi(?:hi)+|xixi+|awok\w*|lol|lmao|ngakak|kocak|receh|becanda|bercanda|jokes?|lucu)\b|[😂🤣😆😹]/giu;
const SARCASM = /\b(?:makasih banget ya|bagus banget deh|hebat banget sih|pinter banget|ya ampun pinter|mantap sekali|thanks a lot)\b.*(?:[🙄😒]|\.{3}|\b(?:error lagi|salah lagi|rusak lagi|gagal lagi)\b)|[🙄😒]/iu;
const VENT = /\b(?:cuma mau cerita|mau curhat|curhat|dengerin aja|pengen didengerin|aku cuma butuh|gak usah kasih solusi|nggak butuh solusi|just vent|just listen)\b/i;
const INTENSIFIER = /\b(?:banget|bgt|parah|sangat|sekali|sumpah|beneran|bener2|really|so much)\b|!{2,}|[A-Z]{5,}/g;

export function readEmotion(raw: string): EmotionRead {
  const text = String(raw ?? '').slice(0, 2000);
  const cues: string[] = [];
  if (CRISIS.test(text)) return { mood: 'krisis', intensity: 3, joking: false, sarcasm: false, venting: true, cues: ['krisis'] };
  const scores = LEX.map(([mood, re]) => { const m = text.match(re) ?? []; if (m.length) cues.push(...m.slice(0, 2).map((x) => x.toLowerCase())); return [mood, m.length] as const; });
  const laughs = (text.match(LAUGH) ?? []).length;
  const sarcasm = SARCASM.test(text);
  const venting = VENT.test(text);
  const best = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  // A laugh next to a complaint ("capek bgt wkwk") is self-deprecating humour, not happiness.
  let mood: Mood = best[1] ? best[0] : laughs ? 'senang' : 'netral';
  if (sarcasm && mood === 'senang') mood = 'marah';
  const boost = (text.match(INTENSIFIER) ?? []).length;
  const intensity = (mood === 'netral' ? 0 : Math.min(3, best[1] + (boost ? 1 : 0) + (venting ? 1 : 0) || 1)) as EmotionRead['intensity'];
  if (laughs) cues.push('tertawa');
  if (sarcasm) cues.push('sarkas');
  if (venting) cues.push('curhat');
  return { mood, intensity, joking: laughs > 0 && !sarcasm, sarcasm, venting, cues: [...new Set(cues)].slice(0, 6) };
}

const HINT: Record<Mood, string> = {
  netral: '',
  senang: 'Pengguna terdengar senang. Ikut senang secara wajar dan singkat, lalu bantu.',
  sedih: 'Pengguna terdengar sedih. Akui perasaannya dengan satu kalimat hangat yang tidak menggurui, baru bantu. Jangan buru-buru memberi daftar solusi.',
  marah: 'Pengguna terdengar kesal. Tetap tenang, jangan defensif, akui masalahnya secara langsung, dan fokus memperbaiki.',
  cemas: 'Pengguna terdengar cemas. Tenangkan dengan fakta yang jelas, pecah masalah menjadi langkah kecil, hindari menakut-nakuti.',
  lelah: 'Pengguna terdengar lelah. Jawab lebih ringkas, tawarkan mengambil alih pekerjaan yang bisa dikerjakan ABUD.',
  bingung: 'Pengguna terdengar bingung. Jelaskan lebih sederhana dengan satu contoh konkret, cek pemahaman dengan satu pertanyaan.',
  krisis: 'Pengguna mungkin sedang dalam bahaya atau berpikir menyakiti diri. Prioritaskan keselamatannya: tanggapi dengan hangat dan serius, tanyakan apakah dia aman sekarang, ajak menghubungi orang terdekat atau layanan darurat (119 di Indonesia, atau layanan kesehatan jiwa setempat). Jangan menghakimi, jangan bercanda, jangan memberi informasi yang membahayakan.',
};

/** Tone hint appended to the system prompt. Empty for a neutral turn so most prompts stay unchanged. */
export function emotionGuidance(e: EmotionRead, mode: 'text' | 'voice' = 'text'): string {
  const parts: string[] = [];
  if (HINT[e.mood]) parts.push(HINT[e.mood]);
  if (e.mood !== 'krisis') {
    if (e.venting) parts.push('Pengguna ingin didengarkan. Tanggapi isi ceritanya dulu; tawarkan saran hanya jika diminta.');
    if (e.joking) parts.push('Pengguna sedang bercanda. Boleh balas dengan humor ringan yang nyambung dan tidak menyinggung, tanpa mengorbankan jawaban yang benar.');
    if (e.sarcasm) parts.push('Kalimat pengguna kemungkinan sarkas (bukan pujian). Tanggapi keluhan di baliknya dengan serius.');
  }
  if (!parts.length) return '';
  if (mode === 'voice' && e.mood !== 'krisis') parts.push('Tetap singkat untuk suara.');
  return ' Nada percakapan (petunjuk gaya, bukan izin tindakan): ' + parts.join(' ') + ' Jangan mengaku punya perasaan sendiri dan jangan menyebut bahwa kamu mendeteksi emosi.';
}

export const moodLabel = (m: Mood) => ({ netral: 'netral', senang: 'senang', sedih: 'sedih', marah: 'kesal', cemas: 'cemas', lelah: 'lelah', bingung: 'bingung', krisis: 'butuh perhatian' }[m]);

/**
 * Only what the main mood hint (electron/core/emotion.ts) does not cover: sarcasm, venting, and the rule
 * against claiming feelings. Used where that mood hint is already in the prompt, so tone is not said twice.
 */
export function emotionExtras(e: EmotionRead, mode: 'text' | 'voice' = 'text'): string {
  if (e.mood === 'krisis') return '';
  const parts: string[] = [];
  if (e.venting) parts.push('Pengguna ingin didengarkan. Tanggapi isi ceritanya dulu; tawarkan saran hanya jika diminta.');
  if (e.sarcasm) parts.push('Kalimat pengguna kemungkinan sarkas (bukan pujian). Tanggapi keluhan di baliknya dengan serius.');
  if (!parts.length) return '';
  if (mode === 'voice') parts.push('Tetap singkat untuk suara.');
  return ' Nada percakapan (petunjuk gaya, bukan izin tindakan): ' + parts.join(' ') + ' Jangan mengaku punya perasaan sendiri dan jangan menyebut bahwa kamu mendeteksi emosi.';
}
