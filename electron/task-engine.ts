/**
 * Task Engine (roadmap P1.5) on top of the existing agent loop: Plan → Execute → Observe → Verify →
 * Recover → Report. The loop already executes and observes; this adds
 *  - plan guidance for multi-step requests ("buka X lalu Y, terus Z"),
 *  - a recovery hint attached to a failed tool result, so the model tries a sensible alternative once
 *    instead of giving up or repeating the same call,
 *  - a short step report appended to the answer when there were several steps or a failure.
 * No new permissions: every recovery still goes through the same tools, Guardian and confirmations.
 */
export interface StepRecord { tool: string; ok: boolean; outcome: string; error?: string; simulated?: boolean }

const STEP_SPLIT = /\s*(?:,\s*)?(?:\blalu\b|\bterus\b|\bkemudian\b|\bhabis itu\b|\bsetelah itu\b|\bsesudah itu\b|\bdan juga\b|\bthen\b|\band then\b|\bafter that\b|;)\s*/i;
const ACTION = /\b(?:buka\w*|open|jalankan|putar\w*|play|cari\w*|search|catat\w*|simpan\w*|simpen\w*|buat\w*|bikin\w*|ingat\w*|ingetin|remind\w*|setel\w*|ketik\w*|type|kirim\w*|send|tutup\w*|baca\w*|read|analisis\w*|hitung\w*|cek|periksa\w*|screenshot|jadwal\w*)\b/i;

/** The request asks for two or more actions in sequence. */
export function multiStep(text: string): boolean {
  const parts = String(text ?? '').slice(0, 1500).split(STEP_SPLIT).filter(p => ACTION.test(p));
  return parts.length >= 2;
}

/** System guidance for the loop. Empty for single-step requests (no extra tokens). */
export function planGuidance(text: string): string {
  if (!multiStep(text)) return '';
  return '\nTugas bertahap: (1) susun rencana singkat urutan langkah dalam pikiranmu, (2) jalankan satu langkah per tool sesuai urutan, (3) periksa hasil tiap langkah sebelum lanjut, (4) kalau satu langkah gagal, coba satu alternatif yang masuk akal (lihat petunjuk recovery di hasil tool) lalu lanjutkan langkah lain yang tidak bergantung padanya, (5) akhiri dengan laporan singkat: apa yang berhasil, apa yang gagal dan kenapa. Jangan mengulang tool yang sama dengan argumen yang sama.';
}

/** A hint for the model after a failed tool call: a concrete alternative, never a new permission. */
export function recoveryHint(tool: string, error: string): string | undefined {
  const e = String(error ?? '').toLowerCase();
  if (/ditolak pemilik|computer_use_denied|dibatalkan/.test(e)) return 'Pemilik menolak tindakan ini. Jangan coba cara lain untuk tindakan yang sama; laporkan saja.';
  if (/akses penuh/.test(e)) return 'Butuh akses penuh. Jangan cari jalan lain; beri tahu pemilik untuk mengetik "izinkan akses penuh" bila mau.';
  if (tool === 'open_installed_app' && /tidak ditemukan/.test(e)) return 'Aplikasi tidak terinstal. Alternatif: buka versi web-nya dengan open_url (misalnya https://open.spotify.com untuk Spotify) atau cari dengan search_web, lalu laporkan bahwa aplikasinya tidak ada.';
  if (tool === 'open_file' && /tidak ditemukan/.test(e)) return 'File tidak ketemu. Coba sekali lagi dengan kata kunci yang lebih pendek (satu atau dua kata khas dari nama file); kalau tetap tidak ada, tanyakan nama filenya.';
  if (tool === 'inspect_screen' && /model vision|vision ollama|ollama/.test(e)) return 'AI vision lokal belum ada. Untuk membaca tulisan di layar pakai read_screen_text (OCR di perangkat, teks sensitif disamarkan); jelaskan bahwa gambar/warna tidak bisa dinilai tanpa AI vision.';
  if (/chrome tidak ditemukan|chrome gagal/.test(e) && tool !== 'open_url') return 'Chrome tidak tersedia. Pakai open_url untuk membuka alamat yang sama di browser bawaan.';
  if (/hanya tersedia di windows/.test(e)) return 'Tidak tersedia di sistem ini. Cari tool lain yang setara (misalnya open_installed_app atau open_url); kalau tidak ada, jelaskan keterbatasannya.';
  if (/tidak diizinkan|izin|permission/.test(e)) return 'Izin untuk tool ini mati di Pengaturan. Jangan cari jalan lain; sebutkan pengaturan yang perlu dinyalakan.';
  if (/batas waktu|timeout|tidak merespons/.test(e)) return 'Waktu habis. Boleh coba sekali lagi; kalau gagal lagi, laporkan.';
  if (/invalid|tidak valid|expected|required|zod/.test(e)) return 'Argumen tidak sesuai skema. Perbaiki argumennya sesuai deskripsi tool lalu coba sekali lagi.';
  return undefined;
}

/** Attaches the recovery hint to a failed tool result. */
export function withRecovery<T extends { ok: boolean; error?: string }>(tool: string, result: T): T & { recovery?: string } {
  if (result.ok) return result;
  const hint = recoveryHint(tool, result.error ?? '');
  return hint ? { ...result, recovery: hint } : result;
}

/** Step report for the owner when there were several steps or something failed. */
export function stepReport(steps: StepRecord[]): string {
  if (!steps.length || (steps.length < 2 && steps.every(s => s.ok))) return '';
  const mark = (s: StepRecord) => s.simulated ? '◇' : !s.ok ? '✗' : s.outcome === 'unverified' ? '•' : '✓';
  const line = (s: StepRecord) => `${mark(s)} ${s.tool}${!s.ok && s.error ? `: ${s.error.replace(/\s+/g, ' ').slice(0, 120)}` : s.outcome === 'unverified' && !s.simulated ? ' (dikirim, belum terverifikasi)' : ''}`;
  return '\n\nLangkah:\n' + steps.slice(0, 18).map(line).join('\n');
}
