import { sensitiveClipboard } from './clipboard-intelligence';

/**
 * Cloud agent: when this device has no local tool-capable model (Mac without Ollama), the owner's
 * cloud model (9Router, then Groq) drives ABUD's own tools instead of telling the owner a command.
 * Every tool still runs through action(), with the same Settings switches, validation and
 * desktop confirmations. Only the tool subset relevant to this request is sent, and tool results
 * are capped and screened for secrets before they leave the device.
 */

/** Tools that never go to a cloud model: local vision on the live screen, and private cross-session memory. */
export const CLOUD_AGENT_EXCLUDED: ReadonlySet<string> = new Set(['inspect_screen', 'recall_history']);

type ToolDef = { type: string; function: { name: string; description?: string; parameters?: unknown } };

const hints: [RegExp, string[]][] = [
  [/\b(?:buka\w*|open|jalankan|launch|start|mulai\w*|aplikasi|app|apps|program)\b/i, ['open_installed_app', 'open_app', 'open_url', 'open_folder', 'open_file', 'open_chrome']],
  [/\b(?:file|berkas|dokumen\w*|document|pdf|docx?|pptx?|xlsx?|excel|word|powerpoint|presentasi|laporan|surat|folder|direktori)\b/i, ['open_file', 'open_folder', 'document_read', 'document_create', 'skill_list', 'skill_run']],
  [/\b(?:chrome|browser|website|situs|web|link|url|youtube|google|spotify|netflix|tiktok|instagram|whatsapp|gmail)\b|https?:\/\//i, ['open_chrome', 'search_web', 'open_url', 'open_installed_app']],
  [/\b(?:cari\w*|search|googling|telusur\w*|riset|research|berita|news|artikel|article|info\w*\s+terbaru|harga|price)\b/i, ['web_research', 'search_web', 'open_chrome']],
  [/\b(?:putar\w*|play|setel\w*|lagu|musik|music|video|nonton|tonton\w*|film)\b/i, ['search_web', 'open_installed_app', 'open_chrome']],
  [/\b(?:cuaca|weather|hujan|suhu)\b/i, ['current_weather', 'current_time']],
  [/\b(?:timer|alarm|ingat\w*|reminder|pengingat|jadwal\w*|schedule|bangun\w*|menit|jam|detik|besok|nanti)\b/i, ['set_timer', 'set_reminder', 'list_reminders', 'create_routine', 'current_time']],
  [/\b(?:kalender|calendar|meeting|rapat|event|acara|agenda)\b/i, ['calendar_upcoming', 'calendar_create', 'current_time']],
  [/\b(?:catat\w*|catatan|note|notes|notulen|memo)\b/i, ['create_note', 'search_notes', 'read_note']],
  [/\b(?:ketik\w*|type|tulis\w*\s+di|isi\w*\s+kolom)\b/i, ['type_text', 'window_find', 'window_focus']],
  [/\b(?:jendela|window|klik|click|tombol|button|fokus\w*|focus)\b/i, ['window_find', 'window_list', 'window_inspect', 'window_focus', 'window_click']],
  [/\b(?:tutup\w*|close|quit|kill|matikan\s+aplikasi|paksa|macet|hang|not\s+responding|aplikasi\s+(?:yang\s+)?(?:jalan|berjalan|terbuka)|proses|process)\b/i, ['app_list_running', 'app_close']],
  [/\b(?:koordinat|posisi|pixel|piksel|klik\s+(?:kanan|di|pada)|right\s*click|double\s*click)\b/i, ['mouse_click']],
  [/\b(?:terminal|powershell|cmd|command\s+line|perintah\s+(?:terminal|shell)|zsh|bash|npm|git|pip|ping)\b/i, ['terminal_run']],
  [/\b(?:screenshot|tangkap\w*\s+layar|capture)\b/i, ['capture_screenshot']],
  // Screen TEXT is read on the device (OS OCR) and masked before it reaches the cloud model.
  [/\b(?:layar|screen|baca\w*\s+(?:error|pesan|tulisan|teks)|error\s+(?:di|yang)|tulisan\s+di|teks\s+di|lagi\s+(?:buka|liat|lihat))\b/i, ['read_screen_text']],
  [/\b(?:ram|cpu|memori\s+(?:pc|laptop)|baterai|battery|disk|storage|sistem|system|spesifikasi|spec)\b/i, ['system_info']],
  [/\b(?:csv|dataset|data|statistik|rata-rata|mean|median|grafik|tabel)\b/i, ['analyze_dataset', 'analyze_numbers']],
  [/\b(?:hitung\w*|kalkulator|calculator)\b/i, ['open_app', 'analyze_numbers']],
  [/\b(?:gambar|foto|image|upscale|perbesar)\b/i, ['upscale_image']],
  [/\b(?:transkrip\w*|transcribe|rekaman|audio)\b/i, ['transcribe_file']],
  [/\b(?:rutinitas|routine|briefing|setiap\s+(?:hari|pagi|malam))\b/i, ['create_routine']],
  [/\b(?:skill|kemampuan|bisa\s+apa)\b/i, ['skill_catalog']],
];

/**
 * The tools a cloud model gets for this request: the relevant ones first, always current_time,
 * at most `limit` (Groq free tier counts every schema token). Order follows the given list.
 */
export function selectCloudTools<T extends ToolDef>(text: string, tools: readonly T[], limit = 12): T[] {
  const allowed = tools.filter(t => !CLOUD_AGENT_EXCLUDED.has(t.function.name));
  const names = new Set(allowed.map(t => t.function.name));
  const score = new Map<string, number>();
  const sample = text.slice(0, 4000);
  for (const [pattern, wanted] of hints) {
    if (!pattern.test(sample)) continue;
    wanted.forEach((n, i) => { if (names.has(n)) score.set(n, (score.get(n) ?? 0) + 10 - Math.min(i, 9)); });
  }
  if (names.has('current_time')) score.set('current_time', Math.max(score.get('current_time') ?? 0, 1));
  // Nothing recognised: a general toolkit, so the model can still act instead of explaining.
  if (score.size <= 1) for (const n of ['open_installed_app', 'open_url', 'search_web', 'web_research', 'open_file', 'set_reminder', 'create_note', 'system_info']) if (names.has(n)) score.set(n, Math.max(score.get(n) ?? 0, 2));
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([n]) => n);
  const pick = new Set(ranked);
  return allowed.filter(t => pick.has(t.function.name));
}

/** A tool result as it may go to the cloud: secrets replaced, size capped. */
export function cloudToolResult(content: string, max = 3500): string {
  const text = String(content ?? '');
  if (sensitiveClipboard(text)) {
    let ok: unknown;
    try { ok = (JSON.parse(text) as { ok?: unknown }).ok; } catch { /* not JSON */ }
    return JSON.stringify({ ok: ok ?? null, redacted: true, note: 'Hasil berisi data yang mirip kredensial dan tidak dikirim ke cloud. Sampaikan ke pengguna bahwa hasilnya ada di ABUD (tab Aktivitas).' });
  }
  return text.length > max ? text.slice(0, max) + '…[dipotong]' : text;
}

/** Messages for a cloud agent step: tool results screened and capped, nothing else changed. */
export function cloudAgentWire<M extends { role: string; content: string | null }>(messages: readonly M[]): M[] {
  return messages.map(m => m.role === 'tool' && typeof m.content === 'string' ? { ...m, content: cloudToolResult(m.content) } : m);
}

export interface CloudAgentGate {
  enableTools: boolean; cloudChat: boolean; cloudAgent?: boolean; remote: boolean; imported: boolean;
  provider: boolean; localReady: boolean; text: string;
}
/** The cloud model may drive tools for this turn. */
export function cloudAgentAllowed(g: CloudAgentGate): boolean {
  return g.enableTools && g.cloudChat && g.cloudAgent !== false && !g.remote && !g.imported && g.provider && !g.localReady && !sensitiveClipboard(g.text);
}

/** Replaces the local-only sentence of the agent system prompt when the cloud drives the tools. */
export const CLOUD_AGENT_NOTE = 'Putaran ini dijalankan model cloud milik pemilik (9Router atau Groq) yang memanggil tool ABUD di perangkat ini. Kalau pengguna meminta tindakan, LANGSUNG panggil tool yang sesuai; jangan pernah menyuruh pengguna mengucapkan, mengetik, atau menjalankan perintah sendiri. Kalau tidak ada tool yang cocok atau tool gagal, katakan singkat apa yang belum bisa dilakukan dan kenapa. Untuk membuka aplikasi terinstal pakai open_installed_app dengan nama aplikasinya; untuk file pakai open_file dengan kata kunci nama file; untuk memutar lagu atau video pakai search_web (YouTube) kecuali pengguna menyebut aplikasi.';

/**
 * Everyday apps any assistant may open by name without "akses penuh" (exact name only, from the
 * Start Menu / Applications list). Everything else still needs the owner's full-access grant.
 */
export const COMMON_APPS: ReadonlySet<string> = new Set([
  'spotify', 'discord', 'obs studio', 'obs', 'google chrome', 'chrome', 'microsoft edge', 'edge', 'safari', 'firefox', 'brave browser',
  'notepad', 'textedit', 'calculator', 'kalkulator', 'microsoft word', 'word', 'microsoft excel', 'excel', 'microsoft powerpoint', 'powerpoint',
  'pages', 'numbers', 'keynote', 'notes', 'reminders', 'calendar', 'music', 'photos', 'preview', 'vlc', 'vlc media player', 'zoom', 'zoom workplace',
  'whatsapp', 'telegram', 'telegram desktop', 'microsoft teams', 'teams', 'slack', 'visual studio code', 'code', 'steam', 'capcut', 'canva', 'figma', 'notion',
]);
const appKey = (s: string) => s.toLowerCase().replace(/\.app$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The app may be opened without full access: its installed name is an everyday app. */
export function commonApp(installedName: string): boolean { return COMMON_APPS.has(appKey(installedName)); }

/** Built-in editor/calculator per OS, for open_app. */
export function builtinAppTarget(platform: NodeJS.Platform, app: 'notepad' | 'calculator', systemRoot = 'C:\\Windows'): { command: string; args: string[] } | undefined {
  if (platform === 'win32') return { command: `${systemRoot}\\System32\\${app === 'notepad' ? 'notepad.exe' : 'calc.exe'}`, args: [] };
  if (platform === 'darwin') return { command: '/usr/bin/open', args: ['-a', app === 'notepad' ? 'TextEdit' : 'Calculator'] };
  return undefined;
}
