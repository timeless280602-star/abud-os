// First-run / per-version dependency readiness.
// Decides what ABUD still needs on this PC (Ollama runtime, a local chat model when local AI is
// allowed, a local vision model when screen analysis is enabled) and what may be installed.
// Pure decisions live here so they are testable; main.ts performs the consented side effects.
import { inferCapabilities } from './core/model-router';
import { modelNameMatches, selectInstalled, type InstalledModel } from './local-intelligence';
import { recommendedModel } from './model-setup';

const GiB = 2 ** 30;
export type RuntimeState = 'ready' | 'stopped' | 'missing' | 'blocked';
export type ReadinessId = 'ollama' | 'chat' | 'vision';
export interface ReadinessItem { id: ReadinessId; label: string; ok: boolean; detail: string; install?: { model?: string; size: string } }
export interface ReadinessInput {
  runtime: RuntimeState;
  wingetAvailable: boolean;
  models: InstalledModel[];
  prefs: { ollamaModel: string; ollamaVisionModel: string };
  needChat: boolean;
  needVision: boolean;
  freeBytes: number;
  totalBytes: number;
}
export interface Readiness { items: ReadinessItem[]; missing: ReadinessItem[]; installable: ReadinessItem[]; adoptVision?: string; adoptAutoChat: boolean }

// Only these vision models may be pulled by ABUD itself; sizes are Ollama library download sizes.
export const VISION_MODELS = [
  { name: 'qwen2.5vl:7b', size: 'sekitar 6 GB', minTotal: 16 * GiB },
  { name: 'qwen2.5vl:3b', size: 'sekitar 3,2 GB', minTotal: 8 * GiB },
  { name: 'moondream', size: 'sekitar 1,7 GB', minTotal: 0 },
] as const;
export type VisionModelName = (typeof VISION_MODELS)[number]['name'];

/** Largest allow-listed vision model that the machine's total RAM can hold comfortably. */
export function recommendedVision(totalBytes: number) {
  if (!Number.isFinite(totalBytes) || totalBytes < 4 * GiB) return null;
  return VISION_MODELS.find((m) => totalBytes >= m.minTotal) ?? null;
}

export function isVisionModel(name: string) {
  const base = name.toLowerCase();
  // gemma3:1b and gemma3:270m are text-only; every other listed family is multimodal.
  if (/^gemma3:(?:1b|270m)\b/.test(base)) return false;
  return inferCapabilities(base).vision;
}

/** Configured vision model if installed, else any installed vision model ABUD can adopt. */
export function installedVision(models: InstalledModel[], configured: string) {
  if (configured) {
    const hit = models.find((m) => modelNameMatches(m.name, configured));
    if (hit) return hit.name;
  }
  return models.filter((m) => isVisionModel(m.name)).sort((a, b) => b.size - a.size)[0]?.name;
}

export function assessReadiness(i: ReadinessInput): Readiness {
  const items: ReadinessItem[] = [];
  const runtimeOk = i.runtime === 'ready' || i.runtime === 'stopped';
  const needOllama = i.needChat || i.needVision;
  let adoptVision: string | undefined;
  let adoptAutoChat = false;
  if (needOllama) {
    items.push({
      id: 'ollama', label: 'Ollama (runtime AI lokal)', ok: runtimeOk,
      detail: i.runtime === 'ready' ? 'Berjalan.' : i.runtime === 'stopped' ? 'Terpasang; ABUD akan menjalankannya saat dibutuhkan.'
        : i.runtime === 'blocked' ? 'Port 11434 dipakai program lain; periksa konflik port.'
        : i.wingetAvailable ? 'Belum terpasang. Bisa diinstal otomatis lewat Windows Package Manager (paket resmi Ollama.Ollama).'
        : 'Belum terpasang dan winget tidak tersedia; unduh dari ollama.com.',
      install: i.runtime === 'missing' && i.wingetAvailable ? { size: 'sekitar 1 GB' } : undefined,
    });
  }
  if (i.needChat) {
    const configured = runtimeOk && i.prefs.ollamaModel ? selectInstalled(i.models, i.prefs.ollamaModel, 'buat laporan', i.freeBytes) : undefined;
    const chat = runtimeOk ? configured ?? selectInstalled(i.models, '', 'buat laporan', i.freeBytes) : undefined;
    // A manual choice that is gone or does not fit is replaced by automatic selection, as before.
    if (chat && i.prefs.ollamaModel && !configured) adoptAutoChat = true;
    const rec = recommendedModel(i.freeBytes);
    items.push({
      id: 'chat', label: 'Model chat lokal (cadangan saat Groq limit/offline)', ok: !!chat,
      detail: chat ? `Tersedia: ${chat.name}${adoptAutoChat ? ` (pilihan manual ${i.prefs.ollamaModel} tidak tersedia; beralih ke otomatis)` : ''}.` : rec ? `Belum ada. Disarankan ${rec.name}.` : 'Belum ada, dan RAM bebas di bawah 4 GB saat ini.',
      install: !chat && rec ? { model: rec.name, size: rec.size } : undefined,
    });
  }
  if (i.needVision) {
    const have = runtimeOk ? installedVision(i.models, i.prefs.ollamaVisionModel) : undefined;
    const rec = recommendedVision(i.totalBytes);
    const configuredOk = !!have && !!i.prefs.ollamaVisionModel && modelNameMatches(have, i.prefs.ollamaVisionModel);
    if (have && !configuredOk) adoptVision = have;
    items.push({
      id: 'vision', label: 'Model vision lokal (untuk "apa yang lagi gue liatin")', ok: !!have,
      detail: configuredOk ? `Tersedia: ${have}.` : have ? `Terpasang ${have}; akan dipilih otomatis di Settings.` : rec ? `Belum ada. Disarankan ${rec.name} sesuai RAM PC ini.` : 'Belum ada, dan RAM PC ini terlalu kecil untuk model vision.',
      install: !have && rec ? { model: rec.name, size: rec.size } : undefined,
    });
  }
  const missing = items.filter((x) => !x.ok);
  // A model can only be installed when the runtime is present or will be installed in the same run.
  const runtimeWillExist = runtimeOk || items.some((x) => x.id === 'ollama' && x.install);
  const installable = missing.filter((x) => x.install && (x.id === 'ollama' || runtimeWillExist));
  return { items, missing, installable, adoptVision, adoptAutoChat };
}

/**
 * Prompt on every launch while something is still missing; only "Jangan tanya lagi" ("never") silences it.
 * A recorded version (from older builds, or "Nanti") no longer hides the dialog.
 */
export function shouldPrompt(promptedVersion: string, r: Readiness) {
  if (promptedVersion === 'never') return false;
  return r.missing.length > 0 || !!r.adoptVision || r.adoptAutoChat;
}

export function readinessDialog(r: Readiness) {
  const lines = r.items.map((x) => `${x.ok ? '✓' : '✗'} ${x.label}\n   ${x.detail}${x.install ? `\n   Download: ${x.install.size}` : ''}`);
  const auto = r.installable.length > 0 || !!r.adoptVision || r.adoptAutoChat;
  return {
    message: r.installable.length ? 'Beberapa komponen ABUD belum siap. Instal sekarang?' : auto ? 'Terapkan model lokal yang sudah terpasang?' : 'Beberapa komponen ABUD belum siap.',
    detail: lines.join('\n\n') + '\n\n' + (auto
      ? 'Instalasi memakai paket resmi dan download gratis, perlu internet dan ruang disk. Progres setiap langkah tampil di panel ABUD dan bisa dibatalkan. Chat Groq tetap jalan selama proses. Tidak ada yang terinstal tanpa persetujuan ini.'
      : 'Bisa diselesaikan kapan saja lewat tombol Siapkan AI lokal.'),
    buttons: auto ? ['Nanti', 'Jangan tanya lagi', r.installable.length ? 'Instal' : 'Terapkan'] : ['Tutup', 'Jangan tanya lagi'],
  };
}

/** Models ABUD itself may download: the recommended chat models and the allow-listed vision models. */
export const PULLABLE_MODELS: readonly string[] = ['qwen3:4b', 'qwen3:1.7b', ...VISION_MODELS.map((m) => m.name)];
export interface PullProgress { status: string; completed: number; total: number }

/**
 * Streams `/api/pull` and reports real byte progress summed over all layers. Resolves only after
 * Ollama reports `success`; an `error` line, a broken stream or a stalled download rejects.
 */
export async function pullModel(model: string, signal: AbortSignal, onProgress: (p: PullProgress) => void = () => {}, transport: typeof fetch = fetch, stallMs = 3 * 60 * 1000) {
  if (!PULLABLE_MODELS.includes(model)) throw Error('Model tidak diizinkan.');
  signal.throwIfAborted();
  const stall = new AbortController();
  let timer = setTimeout(() => stall.abort(), stallMs);
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stall.abort(), stallMs); };
  const combined = AbortSignal.any([signal, stall.signal, AbortSignal.timeout(3 * 60 * 60 * 1000)]);
  try {
    const r = await transport('http://127.0.0.1:11434/api/pull', { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, stream: true }), signal: combined });
    if (!r.ok || !r.body) { await r.body?.cancel(); throw Error(`Download ${model} gagal (HTTP ${r.status}). Periksa koneksi dan ruang penyimpanan.`); }
    const layers = new Map<string, { completed: number; total: number }>();
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '', success = false;
    const handle = (line: string) => {
      if (!line.trim()) return;
      let m: { status?: unknown; error?: unknown; digest?: unknown; total?: unknown; completed?: unknown };
      try { m = JSON.parse(line); } catch { return; }
      if (typeof m.error === 'string') throw Error(`Ollama: ${m.error.slice(0, 300)}`);
      const status = typeof m.status === 'string' ? m.status.slice(0, 120) : '';
      if (typeof m.digest === 'string' && typeof m.total === 'number' && m.total > 0) {
        layers.set(m.digest, { total: m.total, completed: typeof m.completed === 'number' ? Math.min(m.completed, m.total) : layers.get(m.digest)?.completed ?? 0 });
      }
      if (status === 'success') success = true;
      let completed = 0, total = 0;
      for (const l of layers.values()) { completed += l.completed; total += l.total; }
      onProgress({ status, completed, total });
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      alive(); buffer += value;
      let nl: number;
      while ((nl = buffer.indexOf('\n')) >= 0) { handle(buffer.slice(0, nl)); buffer = buffer.slice(nl + 1); }
    }
    handle(buffer);
    signal.throwIfAborted();
    if (!success) throw Error(`Ollama belum mengonfirmasi download ${model} selesai.`);
  } catch (e) {
    signal.throwIfAborted();
    if (stall.signal.aborted) throw Error(`Download ${model} macet (tidak ada data selama ${Math.round(stallMs / 60000)} menit). Periksa koneksi lalu coba lagi.`);
    throw e;
  } finally { clearTimeout(timer); }
}
