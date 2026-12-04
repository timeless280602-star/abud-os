import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync, createWriteStream } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * RC35: offline AI without Ollama (MacBook Air 2015, macOS 12). A llama.cpp server binary built on CI
 * ships inside ABUD; the small model is downloaded only after the owner presses the button.
 * The server listens on 127.0.0.1 only and stops by itself after a quiet period to give RAM back.
 */
export type OfflineModel = { id: string; label: string; file: string; url: string; approxMB: number; minRamGB: number; note: string };
export const OFFLINE_MODELS: OfflineModel[] = [
  { id: "qwen2.5-1.5b", label: "Qwen2.5 1.5B (disarankan)", file: "qwen2.5-1.5b-instruct-q4_k_m.gguf", url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf", approxMB: 1120, minRamGB: 6, note: "Bahasa Indonesia cukup baik, sekitar 2 GB RAM saat dipakai." },
  { id: "qwen2.5-0.5b", label: "Qwen2.5 0.5B (sangat ringan)", file: "qwen2.5-0.5b-instruct-q4_k_m.gguf", url: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf", approxMB: 490, minRamGB: 3, note: "Paling cepat, jawaban lebih sederhana." },
];
export const OFFLINE_PORT = 39281;
export const OFFLINE_ALIAS = "abud-offline";

export type OfflineConfig = { enabled: boolean; model: string };
export type OfflineStatus = {
  supported: boolean; reason: string; enabled: boolean; model: string; installed: string[];
  running: boolean; downloading: { model: string; done: number; total: number } | null; error: string; models: OfflineModel[];
};

export function binaryName(platform = process.platform, arch = process.arch): string | null {
  if (platform === "darwin" && (arch === "x64" || arch === "arm64")) return `darwin-${arch}/llama-server`;
  if (platform === "win32" && arch === "x64") return "win32-x64/llama-server.exe";
  if (platform === "linux" && arch === "x64") return "linux-x64/llama-server";
  return null;
}

/** Checks a downloaded model: GGUF magic, sensible size, and the SHA-256 Hugging Face published for it. */
export function verifyModel(path: string, expectedSha: string | null, actualSha: string): string | null {
  const st = statSync(path);
  if (st.size < 100 * 2 ** 20) return "File model terlalu kecil (unduhan terputus?)";
  const fd = openSync(path, "r"); const head = Buffer.alloc(4);
  try { readSync(fd, head, 0, 4, 0); } finally { closeSync(fd); }
  if (head.toString("latin1") !== "GGUF") return "File yang diunduh bukan model GGUF";
  if (expectedSha && expectedSha !== actualSha) return "Checksum model tidak cocok; file dihapus";
  return null;
}

/** Hugging Face sends the LFS SHA-256 as x-linked-etag (quoted). Anything else is ignored. */
export function publishedSha(headers: { get(name: string): string | null }): string | null {
  const raw = (headers.get("x-linked-etag") ?? headers.get("etag") ?? "").replace(/^W\//, "").replace(/"/g, "").trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(raw) ? raw : null;
}

export function serverArgs(model: string, port = OFFLINE_PORT, threads = Math.max(1, Math.min(4, Math.floor(cpus().length / 2) || 1)), ctx = 4096): string[] {
  return ["-m", model, "--host", "127.0.0.1", "--port", String(port), "--alias", OFFLINE_ALIAS, "-c", String(ctx), "-t", String(threads), "-ngl", "0", "--jinja"];
}

export class OfflineLlama {
  private child: ChildProcess | null = null;
  private starting: Promise<void> | null = null;
  private idle: NodeJS.Timeout | null = null;
  private dl: { model: string; done: number; total: number; abort: AbortController } | null = null;
  private error = "";
  constructor(
    private readonly root: string,
    private readonly bundledDir: string,
    private readonly opts: { fetch?: typeof fetch; idleMs?: number; log?: (s: string) => void; spawnFn?: typeof spawn } = {},
  ) { mkdirSync(root, { recursive: true }); }

  private get cfgFile() { return join(this.root, "config.json"); }
  config(): OfflineConfig {
    try { const c = JSON.parse(readFileSync(this.cfgFile, "utf8")) as Partial<OfflineConfig>; return { enabled: c.enabled === true, model: OFFLINE_MODELS.some((m) => m.id === c.model) ? c.model! : OFFLINE_MODELS[0].id }; }
    catch { return { enabled: false, model: OFFLINE_MODELS[0].id }; }
  }
  private save(c: OfflineConfig) { writeFileSync(this.cfgFile, JSON.stringify(c), { mode: 0o600 }); }
  modelPath(id: string) { const m = OFFLINE_MODELS.find((x) => x.id === id); return m ? join(this.root, m.file) : ""; }
  installed(): string[] { return OFFLINE_MODELS.filter((m) => existsSync(join(this.root, m.file))).map((m) => m.id); }
  bundledBinary(): string | null { const n = binaryName(); const p = n ? join(this.bundledDir, n) : ""; return p && existsSync(p) ? p : null; }
  supported(): { ok: boolean; reason: string } {
    if (!binaryName()) return { ok: false, reason: "Perangkat ini belum didukung AI offline." };
    if (!this.bundledBinary()) return { ok: false, reason: process.platform === "win32" ? "Di Windows, AI offline memakai Ollama (tombol Siapkan AI lokal di Pengaturan → AI & Model)." : "Mesin AI offline belum ada di versi ABUD ini (pasang patch RC35 atau lebih baru)." };
    return { ok: true, reason: "" };
  }
  status(): OfflineStatus {
    const s = this.supported(); const c = this.config();
    return { supported: s.ok, reason: s.reason, enabled: c.enabled, model: c.model, installed: this.installed(), running: !!this.child && this.child.exitCode === null,
      downloading: this.dl ? { model: this.dl.model, done: this.dl.done, total: this.dl.total } : null, error: this.error, models: OFFLINE_MODELS };
  }
  set(enabled: boolean, model?: string): OfflineStatus {
    const c = this.config();
    const next = { enabled, model: model && OFFLINE_MODELS.some((m) => m.id === model) ? model : c.model };
    if (next.enabled && !this.installed().includes(next.model)) throw Error("Unduh modelnya dulu.");
    this.save(next);
    if (!next.enabled || next.model !== c.model) this.stop();
    return this.status();
  }
  /** Ready means: switched on, model on disk and the engine is in this build. Does not start anything. */
  ready(): boolean { const c = this.config(); return c.enabled && this.supported().ok && this.installed().includes(c.model); }

  async download(id: string, onProgress?: (done: number, total: number) => void): Promise<OfflineStatus> {
    const m = OFFLINE_MODELS.find((x) => x.id === id);
    if (!m) throw Error("Model tidak dikenal");
    if (this.dl) throw Error("Masih mengunduh " + this.dl.model);
    const abort = new AbortController();
    this.dl = { model: id, done: 0, total: m.approxMB * 2 ** 20, abort };
    this.error = "";
    const part = join(this.root, m.file + ".part"), final = join(this.root, m.file);
    try {
      // Hugging Face answers with a redirect to its CDN; the SHA-256 header is on that first answer.
      const f = this.opts.fetch ?? fetch;
      let r = await f(m.url, { redirect: "manual", signal: abort.signal });
      let expected = publishedSha(r.headers);
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        await r.body?.cancel();
        r = await f(new URL(r.headers.get("location")!, m.url).toString(), { redirect: "follow", signal: abort.signal });
      }
      expected ??= publishedSha(r.headers);
      if (!r.ok || !r.body) throw Error(`Unduhan gagal (HTTP ${r.status})`);
      const total = Number(r.headers.get("content-length")) || this.dl.total;
      this.dl.total = total;
      const hash = createHash("sha256");
      const src = Readable.fromWeb(r.body as import("node:stream/web").ReadableStream<Uint8Array>);
      src.on("data", (chunk: Buffer) => { hash.update(chunk); if (this.dl) { this.dl.done += chunk.length; onProgress?.(this.dl.done, total); } });
      await pipeline(src, createWriteStream(part, { mode: 0o600 }));
      const bad = verifyModel(part, expected, hash.digest("hex"));
      if (bad) { rmSync(part, { force: true }); throw Error(bad); }
      renameSync(part, final);
      this.opts.log?.(`Model offline ${m.label} terunduh${expected ? " (SHA-256 cocok)" : ""}`);
      return this.status();
    } catch (e) {
      rmSync(part, { force: true });
      this.error = abort.signal.aborted ? "Unduhan dibatalkan." : String((e as Error)?.message ?? e);
      throw Error(this.error);
    } finally { this.dl = null; }
  }
  cancelDownload() { this.dl?.abort.abort(); }
  remove(id: string): OfflineStatus {
    const p = this.modelPath(id); if (!p) throw Error("Model tidak dikenal");
    if (this.config().model === id) { this.stop(); this.save({ ...this.config(), enabled: false }); }
    rmSync(p, { force: true }); return this.status();
  }

  /** Copies the engine out of app.asar (it cannot run from inside) once per build. */
  private engine(): string {
    const src = this.bundledBinary(); if (!src) throw Error(this.supported().reason);
    const bin = join(this.root, "bin", binaryName()!.split("/").pop()!);
    const want = createHash("sha256").update(readFileSync(src)).digest("hex");
    const stamp = bin + ".sha256";
    if (!existsSync(bin) || !existsSync(stamp) || readFileSync(stamp, "utf8") !== want) {
      mkdirSync(join(this.root, "bin"), { recursive: true });
      copyFileSync(src, bin + ".new"); chmodSync(bin + ".new", 0o755); renameSync(bin + ".new", bin); writeFileSync(stamp, want);
    }
    return bin;
  }

  private touch() {
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => { this.opts.log?.("AI offline berhenti (tidak dipakai) untuk mengembalikan RAM"); this.stop(); }, this.opts.idleMs ?? 10 * 60_000);
    this.idle.unref?.();
  }

  /** Starts the engine if needed and resolves when it answers /health. */
  async ensure(signal?: AbortSignal): Promise<{ port: number; model: string }> {
    if (!this.ready()) throw Error("AI offline belum siap.");
    this.touch();
    if (this.child && this.child.exitCode === null && !this.starting) return { port: OFFLINE_PORT, model: OFFLINE_ALIAS };
    this.starting ??= this.launch(signal).finally(() => { this.starting = null; });
    await this.starting;
    return { port: OFFLINE_PORT, model: OFFLINE_ALIAS };
  }
  private async launch(signal?: AbortSignal) {
    const bin = this.engine();
    const model = this.modelPath(this.config().model);
    let stderr = "";
    const child = (this.opts.spawnFn ?? spawn)(bin, serverArgs(model), { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    this.child = child;
    child.stderr?.on("data", (d: Buffer) => { stderr = (stderr + d.toString()).slice(-2000); });
    let spawnError = "";
    // A missing or blocked engine file emits "error" (not "exit"); unhandled, it would take ABUD down.
    child.on("error", (e: Error) => { spawnError = e.message; this.error = "Mesin AI offline tidak bisa dijalankan: " + e.message; if (this.child === child) this.child = null; });
    child.on("exit", (code) => { if (this.child === child) this.child = null; if (code) this.error = `Mesin AI offline berhenti (kode ${code}). ${stderr.split("\n").filter(Boolean).slice(-2).join(" ")}`.trim(); });
    const until = Date.now() + 90_000;
    while (Date.now() < until) {
      signal?.throwIfAborted();
      if (spawnError || child.exitCode !== null) throw Error(this.error || "Mesin AI offline gagal mulai.");
      try { const r = await (this.opts.fetch ?? fetch)(`http://127.0.0.1:${OFFLINE_PORT}/health`, { signal: AbortSignal.timeout(1500) }); if (r.ok) { this.error = ""; this.opts.log?.("AI offline siap"); return; } } catch { /* still loading */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    this.stop(); throw Error("AI offline terlalu lama memuat model.");
  }
  stop() { if (this.idle) clearTimeout(this.idle); this.idle = null; const c = this.child; this.child = null; if (c && c.exitCode === null) c.kill(); }
}

/** Short, safe system prompt for the small offline model: no tools, no claims of actions. */
export const OFFLINE_SYSTEM = "Kamu ABUD, asisten pribadi. Saat ini ABUD sedang offline dan memakai model kecil di perangkat ini, tanpa internet dan tanpa alat. Jawab singkat, jelas, dan dalam bahasa pengguna. Jangan mengaku sudah membuka aplikasi, membuat file, mencari di internet, atau menjalankan tindakan. Kalau permintaan butuh internet atau tindakan nyata, katakan singkat bahwa itu bisa dilakukan setelah ABUD online lagi.";
