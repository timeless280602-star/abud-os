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

// RC31 (AGT-06): goal verification. After the model stops calling tools on a multi-step request, ABUD checks
// that every requested step was at least attempted; if one was skipped, the model gets one nudge to do it.
const FAMILIES: [RegExp, readonly string[]][] = [
  [/\b(?:catat\w*|catatan|note|notes|simpan\s+catatan)\b/i, ['create_note']],
  [/\b(?:ingat\w*|ingetin|remind\w*|reminder|pengingat|alarm|timer)\b/i, ['set_timer', 'set_reminder', 'create_routine']],
  [/\b(?:jadwal\w*|kalender|calendar|event|acara)\b/i, ['calendar_create', 'set_reminder', 'create_routine']],
  [/\b(?:ketik\w*|type)\b/i, ['type_text']],
  [/\b(?:tutup\w*|close|quit)\b/i, ['app_close', 'window_click']],
  [/\b(?:screenshot|tangkap\s+layar)\b/i, ['capture_screenshot']],
  [/\b(?:baca\w*\s+(?:layar|tulisan|error)|lihat\s+layar|cek\s+layar)\b/i, ['read_screen_text', 'inspect_screen']],
  [/\b(?:analisis\w*|hitung\w*|statistik)\b/i, ['analyze_dataset', 'analyze_numbers']],
  [/\b(?:putar\w*|play|setel\w*)\b/i, ['search_web', 'open_installed_app', 'open_url', 'open_chrome']],
  [/\b(?:cari\w*|search|googling|youtube|google)\b/i, ['search_web', 'web_research', 'open_chrome', 'open_url']],
  [/\b(?:buka\w*|open|jalankan|launch)\b/i, ['open_installed_app', 'open_app', 'open_url', 'open_chrome', 'open_file', 'open_folder', 'search_web']],
];
export type PlannedStep = { text: string; tools: readonly string[] };
/** The steps of a multi-step request that map to a known tool family (others are left to the model). */
export function plannedSteps(text: string): PlannedStep[] {
  if (!multiStep(text)) return [];
  return String(text).slice(0, 1500).split(STEP_SPLIT).map((p) => p.trim()).filter((p) => ACTION.test(p)).flatMap((p) => {
    const f = FAMILIES.find(([re]) => re.test(p));
    return f ? [{ text: p.slice(0, 120), tools: f[1] }] : [];
  }).slice(0, 8);
}
/** Planned steps with no attempted tool from their family. Steps after a refusal are not chased. */
export function missingSteps(text: string, steps: StepRecord[]): PlannedStep[] {
  if (steps.some((s) => !s.ok && /ditolak|dibatalkan|dihentikan/i.test(s.error ?? ''))) return [];
  const used = steps.map((s) => s.tool);
  const left = [...used];
  return plannedSteps(text).filter((p) => {
    const i = left.findIndex((t) => p.tools.includes(t));
    if (i < 0) return true;
    left.splice(i, 1);
    return false;
  });
}
export function goalNudge(missing: PlannedStep[]): string {
  return `[Pemeriksa tujuan ABUD] Permintaan pengguna belum selesai. Langkah yang belum dikerjakan: ${missing.map((m) => `"${m.text}"`).join(', ')}. Kerjakan langkah itu sekarang dengan tool yang sesuai, atau jelaskan singkat kenapa tidak bisa. Jangan ulangi langkah yang sudah berhasil.`;
}
