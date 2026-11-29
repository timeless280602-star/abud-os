// Emotional and humor awareness for Indonesian (formal, informal, slang) and English.
// Deterministic and local: it reads only the current utterance, never stores anything, and only
// adds tone guidance to the prompt. It never changes permissions, routing, tools or data.

export type Mood = 'crisis' | 'sad' | 'stressed' | 'tired' | 'angry' | 'anxious' | 'happy' | 'grateful' | 'joking' | 'neutral';
export interface MoodReading { mood: Mood; intensity: 1 | 2 | 3; cues: string[]; joking: boolean }

const normalize = (raw: string) => raw.toLowerCase().replace(/[“”"']/g, '').replace(/(.)\1{2,}/g, '$1$1').replace(/\s+/g, ' ').trim();
// "gak capek", "ga sedih kok", "not sad" flip the cue off.
const NEG = String.raw`(?:gak|ga|nggak|ngga|enggak|tidak|tak|bukan|not|no|never|jangan)\s+(?:terlalu\s+|begitu\s+|lagi\s+|sedang\s+)?`;

type Rule = { mood: Exclude<Mood, 'joking' | 'neutral'>; re: RegExp; weight: number; label: string };
const rules: Rule[] = [
  // Safety first: explicit self-harm ideation. Kept narrow to avoid false alarms on hyperbole ("mati gaya").
  { mood: 'crisis', weight: 9, label: 'self-harm', re: /\b(?:pengen|ingin|mau|kepikiran|pikiran (?:buat|untuk))\s+(?:bunuh diri|mengakhiri hidup|mati aja|ga(?:k)? (?:mau )?hidup lagi|nyakitin diri)|\b(?:bunuh diri|suicid(?:e|al)|kill myself|end my life|self[- ]harm)\b|\bga(?:k|da)? (?:ada )?(?:gunanya|alasan) (?:gue |gw |aku |saya )?hidup\b/ },
  { mood: 'sad', weight: 3, label: 'sedih', re: /\b(?:sedih|galau|patah hati|nangis|menangis|kecewa|hancur|down banget|lagi down|kesepian|sendirian terus|putus (?:sama|dengan)|ditinggal|kehilangan|berduka|meninggal|sad|heartbroken|lonely|depressed)\b/ },
  { mood: 'stressed', weight: 3, label: 'stres', re: /\b(?:stres+|stress+|pusing banget|mumet|ruwet|overwhelm(?:ed)?|kewalahan|deadline (?:numpuk|mepet)|kerjaan numpuk|burn ?out|tertekan|panik)\b/ },
  { mood: 'tired', weight: 2, label: 'capek', re: /\b(?:capek|cape|capai|lelah|letih|ngantuk|begadang|kurang tidur|tepar|exhausted|tired|sleepy)\b/ },
  { mood: 'angry', weight: 3, label: 'kesal', re: /\b(?:kesel|kesal|marah|bete|sebel|sebal|jengkel|emosi(?: banget)?|anjir(?:lah)?|anjing|bangsat|kampret|sialan|goblok|tolol|bego(?:\s+banget)?|ngeselin|annoyed|angry|pissed|wtf|damn)\b/ },
  { mood: 'anxious', weight: 2, label: 'cemas', re: /\b(?:cemas|khawatir|was-?was|takut|deg-?degan|gelisah|overthinking|nervous|anxious|worried)\b/ },
  { mood: 'grateful', weight: 2, label: 'terima kasih', re: /\b(?:makasih banyak|terima kasih banyak|thanks a lot|thank you so much|lo the best|lu the best|mantap jiwa|you saved me)\b/ },
  { mood: 'happy', weight: 2, label: 'senang', re: /\b(?:senang|seneng|bahagia|happy|asik|asyik|mantap|mantul|keren|yes+|akhirnya berhasil|berhasil|lulus|diterima|naik gaji|gajian|excited|semangat)\b/ },
];
// Laughter, teasing and playful markers. "anjir" alone is ambiguous; with laughter it reads as playful.
const JOKE = /\b(?:w+k+w+k+\w*|ha(?:ha)+\w*|he(?:he)+\w*|hi(?:hi)+\w*|xixi\w*|lol|lmao|rofl|ngakak|becanda|bercanda|canda(?:an)?|jokes?|ngelawak|lawak|receh|garing|kidding)\b|[😂🤣😆😹😜😝]/u;
const INTENSIFIER = /\b(?:banget|bgt|sekali|parah|pol|amat|so much|really|very)\b|!{2,}/;

export function detectMood(raw: string): MoodReading {
  const t = normalize(raw.slice(0, 1200));
  if (!t) return { mood: 'neutral', intensity: 1, cues: [], joking: false };
  const joking = JOKE.test(t);
  let best: { rule: Rule; score: number } | undefined;
  const cues: string[] = [];
  for (const rule of rules) {
    const m = rule.re.exec(t);
    if (!m) continue;
    // Negated cue ("ga capek kok") does not count, except crisis which is never discounted.
    const before = t.slice(Math.max(0, m.index - 24), m.index);
    if (rule.mood !== 'crisis' && new RegExp(NEG + '$').test(before)) continue;
    cues.push(rule.label);
    const score = rule.weight;
    if (!best || score > best.score) best = { rule, score };
  }
  if (best?.rule.mood === 'crisis') return { mood: 'crisis', intensity: 3, cues, joking: false };
  // Laughing while swearing ("anjir wkwk") is playful, not angry.
  if (joking && (!best || best.rule.mood === 'angry' || best.rule.mood === 'happy')) return { mood: 'joking', intensity: 1, cues: [...cues, 'bercanda'], joking: true };
  if (!best) return { mood: 'neutral', intensity: 1, cues, joking };
  const intensity: 1 | 2 | 3 = INTENSIFIER.test(t) ? (cues.length > 1 ? 3 : 2) : 1;
  return { mood: best.rule.mood, intensity, cues, joking };
}

const guidance: Record<Exclude<Mood, 'neutral'>, string> = {
  crisis: 'Pengguna menyiratkan keinginan menyakiti diri atau mengakhiri hidup. Utamakan keselamatan: tanggapi dengan hangat, serius, dan tidak menghakimi; jangan bercanda; jangan memberi cara atau detail berbahaya. Ajak ia menghubungi orang terdekat sekarang dan layanan darurat 112 atau 119; sebutkan bahwa bicara dengan profesional (psikolog/psikiater) bisa membantu. Tanyakan apakah ia aman saat ini.',
  sad: 'Pengguna terdengar sedih. Akui perasaannya dengan tulus dan singkat sebelum hal lain, jangan langsung menceramahi atau memberi daftar saran panjang; tawarkan bantuan konkret bila relevan. Jangan bercanda kecuali ia yang memulai.',
  stressed: 'Pengguna terdengar stres atau kewalahan. Akui singkat, lalu bantu meringankan: pecah tugas jadi langkah kecil, tawarkan untuk mengerjakan atau mengurutkan prioritas. Nada tenang, jawaban ringkas.',
  tired: 'Pengguna terdengar capek. Jawab ringkas dan to the point; boleh sedikit perhatian (misal menyarankan istirahat) bila wajar, tanpa menggurui.',
  angry: 'Pengguna terdengar kesal. Tetap tenang dan tidak defensif, jangan membalas kasar; akui singkat lalu fokus menyelesaikan masalahnya. Jika kekesalan karena kesalahan ABUD, akui dan perbaiki tanpa permintaan maaf berlebihan.',
  anxious: 'Pengguna terdengar cemas. Beri jawaban menenangkan yang faktual dan jelas, sebutkan langkah yang bisa dilakukan, hindari menakut-nakuti.',
  grateful: 'Pengguna berterima kasih. Balas singkat dan hangat secara natural, tanpa formalitas berlebihan.',
  happy: 'Pengguna sedang senang. Ikut senang secara natural dan singkat, boleh sedikit antusias.',
  joking: 'Pengguna sedang bercanda atau santai. Boleh membalas dengan humor ringan yang nyambung dan sopan (tidak menghina, tidak SARA), tetap jawab inti permintaannya bila ada. Jangan menjelaskan leluconnya.',
};

/** One short tone instruction for the system prompt; empty when the mood is neutral. */
export function moodGuidance(m: MoodReading, mode: 'text' | 'voice' = 'text'): string {
  if (m.mood === 'neutral') return '';
  const strong = m.intensity >= 2 && m.mood !== 'joking' ? ' Perasaannya cukup kuat; beri perhatian lebih.' : '';
  const voice = mode === 'voice' && m.mood !== 'crisis' ? ' Untuk suara, cukup satu kalimat empati yang natural.' : '';
  return `Konteks emosi (sinyal dari teks, bisa keliru; jangan sebut analisis ini ke pengguna): ${guidance[m.mood]}${strong}${voice}`;
}

/** Fixed, safe answer for crisis messages when no model is available or as a prefix the UI can show. */
export const CRISIS_SUPPORT = 'Gue denger lo, dan gue serius soal ini. Lo nggak harus menghadapinya sendirian. Kalau lo merasa nggak aman sekarang, tolong hubungi orang terdekat atau layanan darurat 112 / 119. Ngobrol sama psikolog atau psikiater juga bisa bantu banget. Lo lagi di mana sekarang, dan ada orang yang bisa nemenin?';
