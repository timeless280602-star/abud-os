/**
 * On-device extractive summarisation and importance ranking.
 *
 * Used when no local LLM is available (or as a verified baseline the LLM output
 * is checked against). It only ever quotes sentences that exist in the source,
 * so it cannot hallucinate. Indonesian + English stop words.
 */
import type { ContextItem } from './context-hub';

const STOP = new Set(('yang dan di ke dari untuk dengan pada ini itu atau juga akan dalam tidak ada adalah sebagai oleh karena jadi bisa kami kita saya anda kamu mereka dia telah sudah belum lebih agar supaya bahwa sehingga maka namun tetapi tapi para pun lah kah nya se per the a an and or of to in on for with at by from is are was were be been this that it as not no yes you your we our they their he she i me my'
).split(' '));

export function sentences(text: string): string[] {
  return String(text ?? '')
    .replace(/\r/g, '')
    .split(/(?<=[.!?])\s+|\n{1,}/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 12 && s.length <= 600 && /[\p{L}]/u.test(s))
    // drop quoted reply chains, signatures and legal boilerplate
    .filter((s) => !/^(?:>|on .+ wrote:|pada .+ menulis:|--|sent from my|dikirim dari|unsubscribe|berhenti berlangganan|this email and any attachments|confidential)/i.test(s));
}

const words = (s: string) => s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{3,}/gu)?.filter((w) => !STOP.has(w)) ?? [];

/** Pick up to `max` most central sentences, kept in original order. */
export function extractiveSummary(text: string, max = 3): string[] {
  const list = sentences(text);
  if (list.length <= max) return list;
  const freq = new Map<string, number>();
  for (const s of list) for (const w of new Set(words(s))) freq.set(w, (freq.get(w) ?? 0) + 1);
  const scored = list.map((s, i) => {
    const ws = words(s);
    const base = ws.reduce((a, w) => a + (freq.get(w) ?? 0), 0) / Math.max(4, ws.length);
    const position = i === 0 ? 0.6 : i < 3 ? 0.25 : 0;
    const signal = /\b(?:\d{1,2}[:.]\d{2}|\d{1,2} (?:jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)|deadline|batas|tenggat|harus|wajib|mohon|please|segera|rp\.?\s?\d|invoice|tagihan|meeting|rapat)\b/i.test(s) ? 0.5 : 0;
    return { s, i, score: base + position + signal };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, max).sort((a, b) => a.i - b.i).map((x) => x.s);
}

export interface Ranked { item: ContextItem; score: number; reasons: string[] }

/** Rank emails / tasks by actionable importance using only displayed metadata. */
export function rankImportance(items: ContextItem[]): Ranked[] {
  return items.map((item) => {
    const hay = (item.title + ' ' + (item.snippet ?? '')).toLowerCase();
    const from = (item.subtitle ?? String(item.meta?.from ?? '')).toLowerCase();
    let score = 0; const reasons: string[] = [];
    if (item.meta?.important === true) { score += 2; reasons.push('ditandai penting oleh Gmail'); }
    if (item.meta?.unread === true) { score += 0.5; reasons.push('belum dibaca'); }
    if (/\b(?:urgent|segera|penting|asap|mendesak|important|action required|perlu tindakan)\b/.test(hay)) { score += 2; reasons.push('ada kata mendesak'); }
    if (/\b(?:deadline|tenggat|batas waktu|jatuh tempo|due|expire|kedaluwarsa|hari ini|today|besok|tomorrow)\b/.test(hay)) { score += 1.5; reasons.push('ada tenggat waktu'); }
    if (/\b(?:invoice|tagihan|pembayaran|payment|transfer|gaji|salary|kontrak|contract|tanda tangan|sign)\b/.test(hay)) { score += 1.2; reasons.push('terkait pembayaran/kontrak'); }
    if (/\b(?:meeting|rapat|undangan|invitation|interview|wawancara|jadwal)\b/.test(hay)) { score += 1; reasons.push('undangan/jadwal'); }
    if (/\b(?:verifikasi|verification|kode|code|otp|password|kata sandi|security alert|peringatan keamanan|login baru|new sign-in)\b/.test(hay)) { score += 1; reasons.push('keamanan akun'); }
    if (/\b(?:promo|diskon|sale|newsletter|unsubscribe|webinar gratis|cashback|voucher|flash sale)\b/.test(hay) || /\b(?:no-?reply|newsletter|marketing|promo)\b/.test(from)) { score -= 1.5; reasons.push('kemungkinan promosi/otomatis'); }
    return { item, score, reasons };
  }).sort((a, b) => b.score - a.score || a.item.ordinal - b.item.ordinal);
}
