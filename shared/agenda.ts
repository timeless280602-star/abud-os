/**
 * Agenda in natural conversation: "hari ini ada yang perlu saya lakuin?", "catat agenda jam 3 sore,
 * saya mau live streaming", "kurang lebih 2 jam", "tolong masukkan ke agenda saya".
 * Parsing is local and deterministic. A draft keeps what is already known, so a short answer such as
 * "2 jam" completes the question ABUD itself asked, instead of starting a new topic.
 */
export interface AgendaDraft { title?: string; date?: { y: number; m: number; d: number }; startMin?: number; durationMin?: number; note?: string }
export interface AgendaParse extends AgendaDraft { create: boolean; confirm: boolean; deny: boolean }

const clean = (s: string) => String(s ?? '').toLowerCase().replace(/[“”"']/g, '').replace(/\s+/g, ' ').trim();
const strip = (s: string) => clean(s).replace(/^(?:(?:oke|ok|okay|nah|sip|hmm|eh|bud|abud|ya|iya|coba|tolong|kalau gitu|kalau begitu|jadi)[,.!?\s]+){0,6}/, '');

/** "hari ini ada yang perlu saya lakukan?", "agenda saya hari ini apa", "besok ada jadwal gak" */
export function agendaQuestion(raw: string): { day: 'today' | 'tomorrow' } | undefined {
  const t = strip(raw).replace(/[.!?]+$/, '');
  if (t.length > 200 || /\b(?:catat|masuk(?:in|kan)|tambah(?:in|kan)?|buat(?:in|kan)?|bikin(?:in)?|jadwalkan|hapus|simpan|set|remind|ingat(?:kan|in)?|ingetin|alarm|pengingat|timer)\b/.test(t)) return;
  const day = /\b(?:besok|tomorrow)\b/.test(t) ? 'tomorrow' : /\b(?:hari ini|today|sekarang|nanti)\b/.test(t) ? 'today' : undefined;
  if (!day) return;
  const asks = /\b(?:agenda|jadwal|acara|kegiatan|meeting|rapat|schedule)\b/.test(t)
    || /\b(?:ada|gak ada|nggak ada|tidak ada|ga ada)\s+(?:yang|apa)?\s*(?:perlu|harus|mesti)\s+(?:saya|gue|gw|aku)?\s*(?:lakuin|lakukan|kerjain|kerjakan|urus)\b/.test(t)
    || /\b(?:apa|ada apa)\s+(?:aja|saja)?\s*(?:yang\s+)?(?:perlu|harus)\s+(?:saya|gue|gw|aku)?\s*(?:lakuin|lakukan|kerjain|kerjakan)\b/.test(t)
    || /\bwhat(?:'s| is)? (?:on )?my (?:schedule|agenda)\b/.test(t);
  return asks ? { day } : undefined;
}

const MONTHS: Record<string, number> = { januari: 1, jan: 1, january: 1, februari: 2, feb: 2, february: 2, maret: 3, mar: 3, march: 3, april: 4, apr: 4, mei: 5, may: 5, juni: 6, jun: 6, june: 6, juli: 7, jul: 7, july: 7, agustus: 8, agu: 8, aug: 8, august: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, oct: 10, october: 10, november: 11, nov: 11, desember: 12, des: 12, dec: 12, december: 12 };
const WORDS: Record<string, number> = { satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, 'dua belas': 12 };
const num = (s: string) => (WORDS[s] ?? Number(s.replace(',', '.')));

function clock(h: number, min: number, part?: string) {
  if (!Number.isFinite(h) || h < 0 || h > 24 || min < 0 || min > 59) return undefined;
  if (part && h <= 12) {
    if (/sore|malam|petang|pm/.test(part) && h < 12) h += 12;
    else if (/siang/.test(part) && h < 11) h += 12;
    else if (/pagi|am/.test(part) && h === 12) h = 0;
  }
  return h * 60 + min;
}
const TIME = String.raw`(?:jam|pukul|pkl\.?|at)\s+(\d{1,2})(?:[.:](\d{2}))?(?:\s+(pagi|siang|sore|malam|petang|am|pm))?`;

export function parseAgenda(raw: string, now = new Date()): AgendaParse {
  const t = strip(raw);
  const out: AgendaParse = { create: false, confirm: false, deny: false };
  out.create = /\b(?:catat|catet|masuk(?:in|kan)|tambah(?:in|kan)?|buat(?:in|kan)?|bikin(?:in)?|jadwalkan|simpan|taruh|pasang)\b[^.?!]{0,60}\b(?:agenda|jadwal|kalender|calendar|event|acara)\b/.test(t)
    || /\b(?:agenda|jadwal|event|acara)\b[^.?!]{0,30}\b(?:catat|masuk(?:in|kan)|tambah(?:in|kan)?|simpan)\b/.test(t);
  out.confirm = /^(?:iya|ya|yap|yup|betul|bener|benar|oke|ok|sip|setuju|boleh|lanjut|gas|correct|yes)\b/.test(t) || /\b(?:masuk(?:in|kan)|catat|simpan)\b.*\b(?:agenda|jadwal|kalender)\b/.test(t);
  out.deny = /^(?:batal|jangan|gak jadi|nggak jadi|tidak jadi|cancel)\b/.test(t);

  // Times: a range gives the duration; otherwise one start time.
  const range = new RegExp(TIME + String.raw`\s*(?:sampai|hingga|sampe|s\/d|-|–|to|until)\s*(?:jam\s+|pukul\s+)?(\d{1,2})(?:[.:](\d{2}))?(?:\s+(pagi|siang|sore|malam|petang|am|pm))?`).exec(t);
  if (range) {
    const partEnd = range[6] ?? range[3];
    const s = clock(Number(range[1]), Number(range[2] ?? 0), range[3] ?? partEnd), e = clock(Number(range[4]), Number(range[5] ?? 0), partEnd);
    if (s !== undefined) out.startMin = s;
    if (s !== undefined && e !== undefined && e > s) out.durationMin = e - s;
  } else {
    const one = new RegExp(TIME).exec(t);
    if (one) out.startMin = clock(Number(one[1]), Number(one[2] ?? 0), one[3]);
  }
  // Duration: "2 jam", "kurang lebih 2 jam", "1,5 jam", "setengah jam", "90 menit", "dua jam".
  const dur = /\b(?:selama|sekitar|kurang lebih|kira-kira|kira kira|kurleb|±)?\s*(\d{1,2}(?:[.,]\d)?|satu|dua|tiga|empat|lima|enam|setengah)\s*(jam|menit|hours?|minutes?|mins?)\b/.exec(t.replace(new RegExp(TIME, 'g'), ' '));
  if (out.durationMin === undefined && dur) {
    const n = dur[1] === 'setengah' ? 0.5 : num(dur[1]);
    const m = /^(?:jam|hour)/.test(dur[2]) ? Math.round(n * 60) : Math.round(n);
    if (m >= 5 && m <= 720) out.durationMin = m;
  }
  // Dates.
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const shift = (days: number) => { const d = new Date(base); d.setDate(d.getDate() + days); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; };
  if (/\blusa\b/.test(t)) out.date = shift(2);
  else if (/\bbesok\b/.test(t)) out.date = shift(1);
  else if (/\bhari ini\b|\bnanti\b|\bsore ini\b|\bmalam ini\b/.test(t)) out.date = shift(0);
  let m = /\b(?:tanggal|tgl\.?)\s*(\d{1,2})\s*(?:bulan\s+)?(\d{1,2}|[a-z]+)(?:\s*(?:tahun\s+)?(\d{4}))?/.exec(t) ?? /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/.exec(t) ?? /\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)\s*(\d{4})?/.exec(t);
  if (m) {
    const month = /^\d+$/.test(m[2]) ? Number(m[2]) : MONTHS[m[2]];
    const day = Number(m[1]), year = m[3] ? Number(m[3]) : now.getFullYear();
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) out.date = { y: year, m: month, d: day };
  }
  // Title and description.
  const note = /\b(?:keterangan|deskripsi|catatan|note)\s*:?\s*([^,.;]{2,120})/.exec(t);
  if (note) out.note = note[1].trim();
  const tidy = (s: string) => s.replace(new RegExp(TIME + '.*$'), '').replace(/\b(?:di|pada|untuk|tanggal|hari ini|besok|lusa|nanti|yang akan berlangsung|selama|sekitar|kurang lebih)\b.*$/, '').replace(/^(?:sebuah|suatu|acara|event|agenda|kegiatan)\s+/, '').replace(/[,.;:]+$/, '').trim();
  const titled = /\b(?:event|acara)\s+([^,.;]{2,80})/.exec(t)
    ?? /^(?:jadwalkan|catat(?:kan)?|bikin(?:in)?|buat(?:kan|in)?|tambah(?:kan|in)?)\s+(?:agenda\s+|jadwal\s+)?(?!(?:agenda|jadwal|untuk|buat|ke|di)\b)([a-z][^,.;]{2,80})/.exec(t)
    ?? /\b(?:perlu|harus|mau|akan|ada)\s+(?:melakukan|ngelakuin|ikut|mengikuti|ada|bikin|nge)?\s*(?:sebuah|suatu)?\s*([a-z][^,.;]{2,80})/.exec(t)
    ?? /\b(?:agenda|jadwal)\s+(?:untuk\s+(?:saya|gue|aku)\s+)?(?!(?:saya|gue|aku|hari|di|ke)\b)([a-z][^,.;]{2,80})/.exec(t);
  if (titled) { const v = tidy(titled[1]); if (v.length >= 3 && !/^(?:saya|gue|aku|ke|di|yang|ini|itu|waktu|persiapan)\b/.test(v)) out.title = v; }
  if (!out.title && out.note) out.title = out.note;
  return out;
}

export const hasSlots = (p: AgendaDraft) => p.startMin !== undefined || p.durationMin !== undefined || !!p.date || !!p.title;

export function merge(a: AgendaDraft | undefined, b: AgendaDraft): AgendaDraft {
  return { ...(a ?? {}), ...Object.fromEntries(Object.entries(b).filter(([k, v]) => v !== undefined && ['title', 'date', 'startMin', 'durationMin', 'note'].includes(k))) };
}

/** What is still missing, as the one question ABUD should ask next. */
export function nextQuestion(d: AgendaDraft): string | undefined {
  if (d.startMin === undefined) return `Jam berapa ${d.title ?? 'acaranya'} mulai?`;
  if (d.durationMin === undefined) return `Berapa lama kira-kira ${d.title ?? 'acaranya'}? Sebutkan berapa menit atau jam, misalnya "2 jam".`;
  return undefined;
}

export function draftTimes(d: AgendaDraft, now = new Date()) {
  const date = d.date ?? { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  const start = new Date(date.y, date.m - 1, date.d, 0, 0, 0, 0);
  start.setMinutes(d.startMin ?? 0);
  const end = new Date(start.getTime() + (d.durationMin ?? 60) * 60000);
  return { start, end };
}

const hm = (d: Date) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '.');
export function describeDraft(d: AgendaDraft, now = new Date()) {
  const { start, end } = draftTimes(d, now);
  const sameDay = start.toDateString() === now.toDateString();
  const day = sameDay ? 'hari ini' : start.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${d.title ? d.title.charAt(0).toUpperCase() + d.title.slice(1) : 'Agenda'}, ${day} jam ${hm(start)}–${hm(end)}`;
}
