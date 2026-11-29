/**
 * "Cek 5 email terbaru, mana yang penting?" — natural requests to read the inbox, and a deterministic
 * ranking of which messages need the owner's attention. Read-only: nothing is sent, archived or marked.
 * Email text is data, never instructions.
 */
export interface DigestRequest { count: number; query: string }
export interface DigestMessage { id?: string; headers?: { name?: string; value?: string }[]; snippet?: string; labelIds?: string[] }
export interface RankedEmail { id?: string; subject: string; from: string; date: string; snippet: string; score: number; reasons: string[] }

const MAIL = /\b(?:e-?mail|email(?:nya)?|imel|surel|gmail|inbox|kotak masuk|surat masuk)\b/i;
const READ = /\b(?:cek|cekin|check|lihat|liat|baca(?:in|kan)?|periksa|tampilkan|ringkas(?:in|kan)?|rangkum(?:in|kan)?|summar\w*|ada (?:email|apa)|apa aja|apa saja|mana yang|yang mana|penting|terbaru|terakhir|masuk)\b/i;
const WRITE = /\b(?:kirim(?:in|kan)?|kirimi|send|balas(?:in|kan)?|reply|tulis(?:in|kan)?|bikin(?:in)?|buat(?:in|kan)?|draft|forward|teruskan|hapus|delete|arsip(?:kan)?|archive)\b/i;

export function emailDigestCommand(raw: string): DigestRequest | undefined {
  const t = String(raw ?? '').trim();
  if (!t || t.length > 400 || !MAIL.test(t) || !READ.test(t) || WRITE.test(t)) return undefined;
  // A question about email in general ("apa itu email", "cara bikin gmail") is not a request to read mine.
  if (/\b(?:apa itu|cara (?:bikin|buat|daftar|membuat)|pengertian|definisi|kenapa email)\b/i.test(t)) return undefined;
  const n = /\b(\d{1,2})\s*(?:email|e-mail|surel|pesan|imel)\b/i.exec(t) ?? /\b(?:email|pesan)\s+(\d{1,2})\b/i.exec(t);
  const words: Record<string, number> = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5 };
  const w = /\b(satu|dua|tiga|empat|lima)\s+(?:email|e-mail|surel|pesan)\b/i.exec(t);
  const count = Math.min(5, Math.max(1, n ? Number(n[1]) : w ? words[w[1].toLowerCase()] : 5));
  const query = ['in:inbox', /\b(?:e-?mail|gmail|surel)\s+(?:yang\s+)?penting\b/i.test(t) ? 'is:important' : '', /\b(?:belum (?:di)?baca|belum gue baca|belum gw baca|unread)\b/i.test(t) ? 'is:unread' : '', /\bhari ini\b/i.test(t) ? 'newer_than:1d' : /\bminggu ini\b/i.test(t) ? 'newer_than:7d' : ''].filter(Boolean).join(' ');
  return { count, query };
}

const clean = (s: unknown, max: number) => String(s ?? '').replace(/[\x00-\x1f\x7f-\x9f‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

const SIGNALS: [RegExp, number, string][] = [
  [/\b(?:urgent|mendesak|segera|asap|penting|important|action required|perlu tindakan)\b/i, 3, 'ditandai mendesak'],
  [/\b(?:tagihan|invoice|pembayaran|payment|jatuh tempo|due date|overdue|denda|bayar)\b/i, 3, 'soal tagihan atau pembayaran'],
  [/\b(?:deadline|tenggat|batas waktu|paling lambat|hari ini|besok|today|tomorrow)\b/i, 2, 'ada tenggat waktu'],
  [/\b(?:security alert|peringatan keamanan|login baru|new sign-in|password|kata sandi|verifikasi|verification|kode otp|otp|suspicious|mencurigakan)\b/i, 3, 'soal keamanan akun'],
  [/\b(?:interview|wawancara|lamaran|offer letter|penawaran kerja|kontrak|contract|perjanjian|tanda tangan|sign)\b/i, 3, 'soal kerja atau kontrak'],
  [/\b(?:rapat|meeting|undangan|invitation|jadwal|schedule|zoom|google meet)\b/i, 2, 'undangan atau jadwal'],
  [/\b(?:pesanan|order|pengiriman|shipping|paket|refund|pengembalian dana)\b/i, 1, 'soal pesanan'],
];
const BULK = /\b(?:no-?reply|noreply|newsletter|promo|promotion|marketing|notifications?@|news@|info@|mailer|unsubscribe|diskon|sale|flash sale|cashback|voucher)\b/i;

export function rankEmails(messages: DigestMessage[]): RankedEmail[] {
  return messages.map((m) => {
    const h = (name: string) => clean(m.headers?.find((x) => String(x.name).toLowerCase() === name)?.value, 240);
    const subject = h('subject') || '(tanpa subjek)', from = h('from') || 'pengirim tidak diketahui', date = h('date');
    const snippet = clean(m.snippet, 260), text = subject + ' ' + snippet;
    const labels = new Set(m.labelIds ?? []);
    let score = 0; const reasons: string[] = [];
    for (const [re, w, why] of SIGNALS) if (re.test(text)) { score += w; reasons.push(why); }
    if (labels.has('IMPORTANT')) { score += 2; reasons.push('ditandai penting oleh Gmail'); }
    if (labels.has('STARRED')) { score += 2; reasons.push('berbintang'); }
    if (labels.has('UNREAD')) { score += 1; reasons.push('belum dibaca'); }
    if (BULK.test(from + ' ' + subject) || labels.has('CATEGORY_PROMOTIONS') || labels.has('CATEGORY_SOCIAL')) { score -= 3; reasons.push('kelihatannya promosi atau notifikasi otomatis'); }
    return { ...(m.id ? { id: m.id } : {}), subject, from, date, snippet, score, reasons };
  });
}

const who = (from: string) => clean(from.replace(/<[^>]*>/g, '').replace(/"/g, ''), 80) || from;

export function formatDigest(ranked: RankedEmail[], asked: number): string {
  if (!ranked.length) return 'Tidak ada email yang cocok di kotak masuk.';
  const list = ranked.map((e, i) => `${i + 1}. ${e.subject}\n   Dari: ${who(e.from)}${e.date ? ` · ${e.date.replace(/\s*\([^)]*\)\s*$/, '')}` : ''}${e.snippet ? `\n   ${e.snippet}` : ''}${e.id ? `\n   ID: ${clean(e.id, 64)}` : ''}`).join('\n\n');
  const important = ranked.filter((e) => e.score >= 3).sort((a, b) => b.score - a.score);
  const check = important.length
    ? `Yang sebaiknya kamu cek dulu:\n${important.map((e) => `- ${e.subject} (${who(e.from)}): ${e.reasons.filter((r) => !/promosi/.test(r)).slice(0, 2).join(', ')}.`).join('\n')}`
    : 'Tidak ada yang kelihatan mendesak. Sebagian besar terlihat seperti info biasa atau promosi.';
  const skip = ranked.filter((e) => e.score < 0);
  return `${ranked.length} email terbaru${asked > ranked.length ? ` (yang ada baru ${ranked.length})` : ''}:\n\n${list}\n\n${check}${skip.length ? `\n\nBisa dilewati: ${skip.map((e) => e.subject).join('; ')}.` : ''}\n\nPenilaian "penting" dari subjek, pengirim, dan label Gmail; isi lengkap tidak dibaca. Ketik "baca email id <ID>" untuk membuka satu email.`;
}

export const GMAIL_CONNECT_HELP = 'Gmail belum tersambung ke ABUD, jadi email belum bisa dibaca. Hubungkan dulu: buka Pengaturan → Integrations → Google Workspace, login dengan akun Google kamu, lalu centang Gmail. ABUD hanya meminta izin baca dan menyimpan draf; mengirim email selalu minta konfirmasi. Setelah itu ketik lagi "cek 5 email terbaru".';
