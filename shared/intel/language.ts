/**
 * Reply in the language the owner speaks. Arabic counts even when speech-to-text wrote it in Latin
 * letters ("uridu anta takallam bil lughatil arabiyah", "kaifa haluk ya Abud"). English is answered in
 * English. The assistant's name is always ABUD (Abud, Abood, ya Abud) and is never translated.
 */
export type ReplyLanguage = 'ar' | 'en' | 'id' | 'other';

const AR_LATIN = new Set(['ana', 'anta', 'anti', 'antum', 'nahnu', 'uridu', 'urid', 'nurid', 'nuridu', 'takallam', 'tatakallam', 'takalam', 'atakallam', 'bil', 'bilughah', 'bilugat', 'bilogat', 'bilogotul', 'lughah', 'lugha', 'lughatil', 'lugat', 'arabiyah', 'arabiya', 'arabiyya', 'arobiyah', 'arubiah', 'kaifa', 'kaifal', 'kaifar', 'kayfa', 'kaif', 'haluk', 'halak', 'haluka', 'halk', 'naam', "na'am", 'naham', 'syukran', 'shukran', 'marhaban', 'ahlan', 'akhi', 'ukhti', "ma'i", 'maai', 'mai', 'hal', 'tastati', 'tastatiu', 'yumkin', 'mumkin', 'sabahul', 'masaul', 'khair', 'khoir', 'bikhair', 'alhamdulillah', 'ilal', 'liqo', 'maassalamah', 'wa', 'min', 'fadlak', 'afwan', 'ayna', 'mada', 'madza', 'limadza', 'kam', 'jayyid', 'tayyib', 'ismi', 'ismuka']);
const AR_STRONG = new Set(['arubiah', 'arobiyah', 'belugat', 'bilogat', 'bilogotul', 'uridu', 'nuridu', 'takallam', 'tatakallam', 'kaifa', 'kayfa', 'haluk', 'haluka', 'arabiyah', 'arabiya', 'arabiyya', 'bilughah', 'lughatil', 'syukran', 'shukran', 'marhaban', 'naam', "na'am", 'ismi', 'ismuka', 'madza', 'limadza', 'jayyid', 'tayyib', 'bikhair', 'kaifal', 'kaifar']);
const EN = new Set(['the', 'is', 'are', 'you', 'your', 'what', "what's", 'whats', 'how', 'can', 'could', 'please', 'i', "i'm", 'im', 'my', 'me', 'man', 'up', 'do', 'does', 'this', 'that', 'with', 'for', 'about', 'tell', 'explain', 'and', 'it', 'of', 'to', 'in', 'hey', 'hello', 'thanks', 'thank', 'would', 'should', 'why', 'when', 'where', 'who', 'doing', 'going', 'good', 'morning', 'today', 'need', 'want', 'help']);
const ID = new Set(['yang', 'dan', 'saya', 'aku', 'gue', 'gw', 'kamu', 'lo', 'lu', 'apa', 'ini', 'itu', 'bisa', 'gak', 'nggak', 'enggak', 'tidak', 'ya', 'dong', 'sih', 'mau', 'buat', 'untuk', 'di', 'ke', 'dari', 'tolong', 'ada', 'aja', 'saja', 'kalau', 'gimana', 'bagaimana', 'kenapa', 'jelasin', 'jelaskan', 'coba', 'udah', 'sudah', 'belum', 'lagi', 'juga', 'dengan', 'kabar', 'hari', 'nih', 'deh', 'kok', 'banget']);
const NAMES = new Set(['abud', 'abood', 'abut', 'abuud', 'bud', 'yabud']);

export function replyLanguage(raw: string): ReplyLanguage | undefined {
  const text = String(raw ?? '');
  // "terjemahkan ke bahasa Inggris: …", "apa bahasa Arabnya kucing?": an Indonesian question about another language.
  if (/\b(?:terjemah(?:kan|in)?|translate(?:in)?|artinya|arti(?:nya)? dari|bahasa (?:inggris|arab)nya|dalam bahasa (?:inggris|arab) (?:itu|apa))\b/i.test(text) && /\b(?:ke|dalam|jadi|bahasa|apa|itu)\b/i.test(text)) return 'id';
  // Other scripts (Chinese, Japanese, Korean, Cyrillic, Thai, Devanagari, Hebrew, Greek): answer in that language.
  const other = (text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0e00-\u0e7f\u0900-\u097f\u0590-\u05ff\u0370-\u03ff]/g) ?? []).length;
  if (other >= 2 && other >= text.replace(/\s/g, '').length * 0.3) return 'other';
  const arabicLetters = (text.match(/[؀-ۿ]/g) ?? []).length;
  if (arabicLetters >= 3 && arabicLetters >= text.replace(/\s/g, '').length * 0.3) return 'ar';
  const words = (text.toLowerCase().match(/[a-z']+/g) ?? []).filter((w) => !NAMES.has(w) && w !== 'ya');
  if (!words.length) return arabicLetters ? 'ar' : undefined;
  // A request to talk in a language is a preference for that language.
  if (/\b(?:bahasa|bicara|ngomong|jawab|balas)\b[^.?!]{0,30}\barab\b/i.test(text) && !/\b(?:jangan|bukan|stop)\b/i.test(text)) return 'ar';
  if (/\b(?:speak|reply|answer|talk)\b[^.?!]{0,20}\benglish\b|\bbahasa inggris\b/i.test(text) && !/\b(?:jangan|bukan|stop)\b/i.test(text)) return 'en';
  let ar = 0, strong = 0, en = 0, id = 0;
  for (const w of words) { if (AR_LATIN.has(w)) ar++; if (AR_STRONG.has(w)) strong++; if (EN.has(w)) en++; if (ID.has(w)) id++; }
  if (strong >= 1 && ar >= 2 && ar >= id) return 'ar';
  if (en >= 2 && en > id * 1.5) return 'en';
  if (id >= 1) return 'id';
  return undefined;
}

/**
 * The language of this turn, or (for a short "ok", "thanks", "2 jam" with no clear language) the language
 * the owner used in the latest earlier turns of the same chat, so an English chat does not flip to Indonesian.
 */
export function conversationLanguage(raw: string, previous: readonly string[] = []): ReplyLanguage | undefined {
  const now = replyLanguage(raw);
  if (now) return now;
  for (const p of [...previous].reverse().slice(0, 4)) { const l = replyLanguage(p); if (l) return l; }
  return undefined;
}
export function languageGuidance(raw: string, previous: readonly string[] = []): string {
  const base = ' Namamu ABUD (dibaca "Abud"). Kalau pengguna memanggil Abud, Abood, Bud, atau "ya Abud", itu namamu: jangan terjemahkan atau artikan sebagai kata lain.';
  const lang = conversationLanguage(raw, previous);
  if (lang === 'other') return base + ' Reply in the same language and script the user just wrote in (not Indonesian, unless they asked).';
  if (lang === 'ar') return base + ' Pengguna sedang berbicara bahasa Arab (bisa jadi ditulis dengan huruf latin oleh pengenal suara). Jawab sepenuhnya dalam bahasa Arab dengan huruf Arab, natural dan singkat, tanpa menerjemahkan ulang ucapannya kecuali diminta. Teruskan bahasa Arab selama pengguna memakai bahasa Arab.';
  if (lang === 'en') return base + ' The user is speaking English. Reply fully in natural English.';
  // Indonesian is the default: no extra hint, except the name rule when the owner calls ABUD by a variant.
  return /\b(?:abood|abut|ya\s+abud)\b/i.test(raw) ? base : '';
}
