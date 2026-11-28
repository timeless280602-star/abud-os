/**
 * Semantic follow-up intent engine for context-bound requests.
 *
 * Scores an utterance against weighted cue families instead of matching one
 * hard-coded sentence. It understands informal Indonesian, English and imperfect
 * STT (via `normalize`), splits compound requests ("bacain yang pertama terus
 * ringkas"), and decides whether the user is talking *about the current context*
 * (workspace / previous tool results) or starting something new.
 *
 * Output is a plan of steps; it is not an authorization. Mutating steps
 * (save to Docs, reply) always go through the app's confirmation policy.
 */
import { normalize, type Normalized } from './normalize';
import { parseReference, type Reference } from './references';

export type FollowIntent =
  | 'read' | 'summarize' | 'explain' | 'important' | 'translate' | 'save-doc'
  | 'reply-draft' | 'count' | 'question' | 'continue' | 'list-again' | 'dismiss' | 'open-link';

export interface FollowStep {
  intent: FollowIntent;
  reference?: Reference;
  /** target language for translate */
  language?: string;
  confidence: number;
  text: string;
}

export interface FollowPlan {
  steps: FollowStep[];
  normalized: Normalized;
  /** true when the utterance refers to existing context at all */
  contextual: boolean;
  /** explicit negation / hypothetical: never act */
  negated: boolean;
}

type Cue = { words: RegExp; weight: number };
const CUES: Record<Exclude<FollowIntent, 'question'>, Cue[]> = {
  read: [
    { words: /\b(?:bacakan|baca|read|bacain|dengar(?:kan)?|lihat isi|tampilkan isi|buka(?:kan)? (?:email|pesan|yang)|open (?:the )?(?:email|first|second|it)|isi(?:nya)? apa|apa isi(?:nya)?|tulisan(?:nya)?)\b/, weight: 0.8 },
    { words: /\b(?:lengkap(?:nya)?|full|keseluruhan|semuanya)\b/, weight: 0.1 },
  ],
  summarize: [
    { words: /\b(?:ringkas(?:kan|an)?|rangkum(?:kan|an)?|summary|summarize|summarise|intinya|inti(?:nya)?|garis besar|poin(?:-poin)? penting|tl;?dr|singkat(?:nya|kan)?)\b/, weight: 0.85 },
  ],
  explain: [
    { words: /\b(?:jelaskan|jelasin|explain|maksud(?:nya)?|arti(?:nya)?|kenapa|mengapa|why|gimana|bagaimana|apa yang dimaksud|paham(?:in)?)\b/, weight: 0.7 },
  ],
  important: [
    { words: /\b(?:penting|urgent|mendesak|prioritas|priority|important|harus (?:dibalas|dibaca)|perlu (?:dibalas|perhatian)|duluan|yang mana dulu)\b/, weight: 0.8 },
  ],
  translate: [
    { words: /\b(?:terjemahkan|terjemahin|translate|artikan ke|dalam bahasa)\b/, weight: 0.9 },
  ],
  'save-doc': [
    { words: /\b(?:simpan|save|export|ekspor|jadikan|bikin(?:in)? jadi|buat jadi|taruh)\b/, weight: 0.45 },
    { words: /\b(?:dokumen|document|docs|google docs|catatan|note|file|pdf|word)\b/, weight: 0.45 },
  ],
  'reply-draft': [
    { words: /\b(?:balas|bales|reply|tanggapi|jawab email|draft balasan|bikin balasan|buat balasan)\b/, weight: 0.85 },
  ],
  count: [
    { words: /\b(?:ada berapa|berapa (?:banyak|email|item|jumlah)|how many|jumlahnya)\b/, weight: 0.85 },
  ],
  continue: [
    { words: /\b(?:lanjutkan|lanjut|teruskan|continue|kerjakan seperti (?:sebelumnya|tadi)|seperti (?:sebelumnya|tadi)|yang belum selesai|resume)\b/, weight: 0.75 },
  ],
  'list-again': [
    { words: /\b(?:tampilkan lagi|lihat lagi|ulangi daftar|daftar(?:nya)? lagi|show (?:it|them) again|buka lagi)\b/, weight: 0.8 },
  ],
  'open-link': [
    { words: /\b(?:buka(?:kan|in)?|open|tampilkan|lihat)\b.{0,30}\b(?:di|in|pakai|pake|lewat|ke)\s+(?:chrome|browser|peramban|edge|firefox|safari)\b/, weight: 0.95 },
    { words: /\b(?:buka(?:kan|in)?|open)\s+(?:(?:artikel|link|tautan|sumber|halaman|web(?:site)?|url)(?:nya)?|the (?:link|article|page|source))\b/, weight: 0.9 },
  ],
  dismiss: [
    { words: /\b(?:tutup (?:panel|workspace|hasil)|sembunyikan|close (?:it|the panel)|hide)\b/, weight: 0.85 },
    { words: /^(?:(?:sudah|udah|ya|oke|ok)\s+)?tutup(?:\s+(?:aja|saja|dulu|ya))?$/, weight: 0.85 },
  ],
};

const QUESTION = /\b(?:apa|siapa|kapan|dimana|di mana|berapa|mana|yang mana|apakah|what|who|when|where|which|does|is there|ada (?:yang|tidak))\b|\?$/;
const CONTEXT_NOUN = /\b(?:link(?:nya)?|tautan(?:nya)?|sumber(?:nya)?|halaman(?:nya)?|workspace|panel|hasil(?:nya)?|laporan(?:nya)?|email(?:nya)?|pesan(?:nya)?|surat|dokumen(?:nya)?|artikel(?:nya)?|riset(?:nya)?|agenda(?:nya)?|jadwal(?:nya)?|acara|event|daftar(?:nya)?|list|item|tulisan(?:nya)?|isi(?:nya)?|inbox|itu|tadi|tersebut|barusan|ini)\b/;
const NEGATION = /\b(?:jangan|tidak usah|tidak perlu|batal(?:kan)?|don'?t|do not|never mind|contoh(?:nya)?|misalnya|andaikan|seandainya)\b/;
const SPLIT = /\s*(?:,\s*)?\b(?:lalu|terus|kemudian|habis itu|setelah itu|abis itu|and then|then|sekalian|dan juga|plus)\b\s*/;
const NEW_TOPIC = /\b(?:ganti topik|topik lain|ngomong(?:in)? yang lain|new topic|change (?:the )?subject|lupakan (?:itu|tadi))\b/;

export function planFollowUp(raw: string, hasContext: boolean): FollowPlan {
  const normalized = normalize(raw);
  const t = normalized.text;
  const negated = NEGATION.test(t);
  if (!t || NEW_TOPIC.test(t)) return { steps: [], normalized, contextual: false, negated };
  const parts = t.split(SPLIT).map((s) => s.trim()).filter(Boolean).slice(0, 4);
  const steps: FollowStep[] = [];
  let lastRef: Reference | undefined;
  for (const part of parts) {
    const step = classify(part, hasContext);
    if (!step) continue;
    // carry a reference across "bacain yang pertama terus ringkas"
    if (!step.reference && lastRef) step.reference = lastRef;
    if (step.reference) lastRef = step.reference;
    steps.push(step);
  }
  // "apa itu X" / "what is X" asks about a new topic; "itu" there is not a pointer to the workspace
  // time expressions ("hari ini", "saat ini") are not pointers either
  const pointerText = t.replace(/\b(?:apa(?:kah)?|siapa) itu\b|\b(?:hari|saat|minggu|bulan|tahun|malam|pagi|sore) ini\b/g, ' ');
  const foreign = foreignContent(t);
  const ref = parseReference(normalized);
  // an explicit position ("yang kedua", "the last one") plus a concrete action verb is a pointer even with extra words
  const positionalAction = !!ref && (ref.kind === 'ordinal' || ref.kind === 'last') && steps.some((s) => s.intent !== 'question');
  const contextual = hasContext && steps.length > 0 && (CONTEXT_NOUN.test(pointerText) || positionalAction || (!foreign && (!!ref || t.split(' ').length <= 6)));
  return { steps: contextual && !negated ? steps : [], normalized, contextual, negated };
}

function classify(part: string, hasContext: boolean): FollowStep | undefined {
  const scores: [FollowIntent, number][] = [];
  for (const [intent, cues] of Object.entries(CUES) as [Exclude<FollowIntent, 'question'>, Cue[]][]) {
    let s = 0;
    for (const c of cues) if (c.words.test(part)) s += c.weight;
    if (s > 0) scores.push([intent, s]);
  }
  const reference = parseReference(part);
  if (reference) for (const s of scores) s[1] += 0.1;
  // "yang penting mana?" is importance, not a generic question
  if (QUESTION.test(part)) scores.push(['question', hasContext && (CONTEXT_NOUN.test(part) || reference) ? 0.55 : 0.3]);
  // bare reference ("yang kedua") means read it
  if (!scores.length && reference && reference.kind !== 'deictic') scores.push(['read', 0.6]);
  if (!scores.length) return;
  scores.sort((a, b) => b[1] - a[1]);
  // explain + summarize together → summarize first is less useful; prefer explain when "jelaskan"
  const [intent, score] = scores[0];
  const step: FollowStep = { intent, confidence: Math.min(1, score), text: part, reference };
  if (intent === 'translate') {
    const m = /\b(?:ke|into|to|bahasa)\s+(inggris|english|indonesia|indonesian|jepang|japanese|arab|arabic|mandarin|chinese|jawa|sunda|korea|korean|perancis|french|jerman|german|spanyol|spanish)\b/.exec(part);
    step.language = m ? m[1] : 'inggris';
  }
  return step.confidence >= 0.45 ? step : undefined;
}

// Words that carry no topic of their own: cue verbs, function words, pronouns, languages.
const FUNCTION_WORDS = new Set(('saya kamu dia kita kami mereka yang dan atau tapi terus lalu dong deh sih aja saja ya tolong coba bisa boleh mau ingin harus perlu sudah belum tidak bukan ' +
  'apa siapa kapan mana dimana berapa bagaimana kenapa mengapa yang mana ada lebih paling sangat banget sekali lagi semua semuanya satu dua tiga ' +
  'bacakan baca read open buka bukakan lihat tampilkan isi isinya ringkas ringkasan rangkum rangkuman summary summarize intinya inti jelaskan explain maksud maksudnya arti artinya ' +
  'penting urgent prioritas important terjemahkan translate ke dalam bahasa inggris english indonesia jepang arab mandarin jawa sunda korea ' +
  'simpan save export jadikan jadi buat dokumen document docs file catatan balas reply draft balasan lanjutkan lanjut continue seperti sebelumnya tadi ' +
  'chrome browser peramban edge firefox safari link tautan sumber halaman artikel artikelnya web website url pake pakai lewat tutup sembunyikan close hide kerjakan bereskan ulangi teruskan resume please the a an it this that one me my is are of to what which first second third last singkat singkatnya detail lengkap lengkapnya untuk buat gw google gdocs drive gmail aja dulu sudah udah oke ok kasih kasi dibalas balas').split(' '));
/** Strip Indonesian affixes (di-/me-/ter- … -kan/-i/-nya) so "dibacakan" matches "baca". */
function stem(w: string): string[] {
  const out = [w];
  const noSuffix = w.replace(/(?:kannya|kan|nya|lah|kah|in|i)$/, '');
  for (const base of [w, noSuffix]) { out.push(base); const p = base.replace(/^(?:di|ter|ke|se|men|mem|meng|me|ber|be)/, ''); if (p.length >= 3) out.push(p); }
  return out;
}
const isFunction = (w: string) => stem(w).some((x) => FUNCTION_WORDS.has(x)) || ENGLISH_FUNCTION.has(w);
const ENGLISH_FUNCTION = new Set('does do did say says said show tell give from about on in for with and or no yes any some there here they them their'.split(' '));
function foreignContent(t: string): boolean {
  return t.split(' ').some((w) => w.length >= 4 && !isFunction(w) && !/^\d+$/.test(w) && !/^(?:pertama|kedua|ketiga|keempat|kelima|terakhir|nomor)$/.test(w));
}
