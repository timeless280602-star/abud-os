import { spawn } from "node:child_process";
import { existsSync, readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { safeUrl } from "./actions";
export function searchUrl(site: "youtube" | "google", query: string) {
  const url = new URL(
    site === "youtube"
      ? "https://www.youtube.com/results"
      : "https://www.google.com/search",
  );
  url.searchParams.set(site === "youtube" ? "search_query" : "q", query);
  return url.href;
}
export function chromeCandidates(env: NodeJS.ProcessEnv = process.env) {
  return [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA]
    .filter((p): p is string => !!p)
    .map((p) => join(p, "Google", "Chrome", "Application", "chrome.exe"));
}
/** macOS: Chrome when installed (system or user Applications), otherwise the default browser. */
export function macBrowserCommand(url: string, exists: (p: string) => boolean, home: string): { args: string[]; browser: "chrome" | "default" } {
  const chrome = ["/Applications/Google Chrome.app", home ? posix.join(home, "Applications", "Google Chrome.app") : ""].filter(Boolean).find(exists);
  return chrome ? { args: ["-a", chrome, url], browser: "chrome" } : { args: [url], browser: "default" };
}
export async function openChrome(url: string, signal?: AbortSignal) {
  safeUrl.parse(url);
  signal?.throwIfAborted();
  if (process.platform === "darwin") {
    const { args, browser } = macBrowserCommand(url, existsSync, process.env.HOME ?? "");
    await new Promise<void>((resolve, reject) => {
      const p = spawn("/usr/bin/open", args, { shell: false, detached: true, stdio: "ignore" });
      p.once("error", () => reject(Error("Browser gagal dibuka")));
      p.once("exit", (code) => (code === 0 ? resolve() : reject(Error(browser === "chrome" ? "Chrome gagal dibuka" : "Browser bawaan gagal dibuka"))));
    });
    return { url, status: browser === "chrome" ? "URL dikirim ke Chrome. Pemuatan halaman belum diverifikasi." : "Chrome tidak ditemukan; URL dibuka di browser bawaan macOS. Pemuatan halaman belum diverifikasi." };
  }
  if (process.platform !== "win32")
    throw Error("Kontrol Chrome ini memerlukan Windows atau macOS.");
  const exe = chromeCandidates().find(existsSync);
  if (!exe)
    throw Error(
      "Google Chrome tidak ditemukan di lokasi instalasi standar. Pasang Chrome terlebih dahulu.",
    );
  await new Promise<void>((resolve, reject) => {
    const p = spawn(exe, ["--new-tab", url], {
      shell: false,
      detached: true,
      stdio: "ignore",
    });
    p.once("error", () => reject(Error("Chrome gagal dibuka")));
    p.once("spawn", () => {
      p.unref();
      resolve();
    });
  });
  return {
    url,
    status: "URL dikirim ke Chrome. Pemuatan halaman belum diverifikasi.",
  };
}
export interface TypingTarget {
  handle: string;
  pid: number;
  started: string;
  title: string;
  app: string;
}
export async function windowsCommand(
  scriptPath: string,
  input: unknown,
  signal?: AbortSignal,
): Promise<any> {
  if (process.platform === "darwin")
    return macCommand(join(dirname(scriptPath), "macos.js"), input, signal);
  if (process.platform !== "win32")
    throw Error("Pengetikan jendela hanya tersedia di Windows dan macOS.");
  signal?.throwIfAborted();
  const code = readFileSync(scriptPath, "utf8");
  const exe = join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  // The full encoded script exceeds Windows' 32767-character command-line limit.
  // External PowerShell cannot read app.asar: materialize only our bundled helper.
  const dir = mkdtempSync(join(tmpdir(), "abud-windows-"));
  const helper = join(dir, "windows.ps1");
  try {
    writeFileSync(helper, "\uFEFF" + code.replace(/^\uFEFF/, ""), "utf8");
    signal?.throwIfAborted();
    return await new Promise((resolve, reject) => {
    const child = spawn(
      exe,
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        helper,
      ],
      { shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
    );
    let out = "";
    let done = false;
    const finish = (error?: Error, value?: unknown) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      error ? reject(error) : resolve(value);
    };
    const abort = () => {
      child.kill();
      finish(Error("Dibatalkan; sebagian teks mungkin sudah masuk."));
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(
        Error(
          "Pengetikan melewati batas waktu. Periksa jendela target sebelum mencoba lagi.",
        ),
      );
    }, 20000);
    signal?.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (b) => {
      out += b.toString();
      if (out.length > 200000) {
        child.kill();
        finish(Error("Respons helper terlalu besar"));
      }
    });
    child.stderr.resume();
    child.on("error", () =>
      finish(Error("Helper Windows tidak dapat dijalankan")),
    );
    child.on("close", () => {
      try {
        const value = JSON.parse(out.replace(/^\uFEFF/, ""));
        if (!value.ok) finish(Error(value.error || "Kontrol Windows gagal"));
        else finish(undefined, value.value);
      } catch {
        finish(
          Error(
            "Kontrol Windows gagal. Pastikan aplikasi tidak berjalan sebagai Administrator.",
          ),
        );
      }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(input));
    });
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort after timeout/cancellation */ }
  }
}

/** Modes the macOS helper implements; anything else stays Windows-only and is refused before spawning. */
export const MAC_HELPER_MODES = new Set(["list", "context-foreground", "type", "ocr", "agent-list", "agent-inspect", "agent-focus", "agent-click"]);
/**
 * macOS counterpart of windowsCommand: runs the bundled JXA helper with /usr/bin/osascript.
 * osascript cannot read inside app.asar, so the helper is copied to a private temp folder first.
 */
export async function macCommand(scriptPath: string, input: unknown, signal?: AbortSignal, osascript = "/usr/bin/osascript"): Promise<any> {
  const mode = (input as { mode?: unknown } | null)?.mode;
  if (typeof mode !== "string" || !MAC_HELPER_MODES.has(mode))
    throw Error("Fitur ini belum tersedia di macOS.");
  signal?.throwIfAborted();
  const code = readFileSync(scriptPath, "utf8");
  const dir = mkdtempSync(join(tmpdir(), "abud-macos-"));
  const helper = join(dir, "macos.js");
  try {
    writeFileSync(helper, code, { encoding: "utf8", mode: 0o600 });
    return await new Promise((resolve, reject) => {
      const child = spawn(osascript, ["-l", "JavaScript", helper, JSON.stringify(input)], { shell: false, stdio: ["ignore", "pipe", "pipe"] });
      let out = "", err = "", done = false;
      const finish = (error?: Error, value?: unknown) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        error ? reject(error) : resolve(value);
      };
      const abort = () => { child.kill(); finish(Error("Dibatalkan; sebagian teks mungkin sudah masuk.")); };
      const timer = setTimeout(() => { child.kill(); finish(Error("Helper macOS melewati batas waktu. Periksa jendela target sebelum mencoba lagi.")); }, 20000);
      signal?.addEventListener("abort", abort, { once: true });
      child.stdout.on("data", (b) => { out += b.toString(); if (out.length > 200000) { child.kill(); finish(Error("Respons helper terlalu besar")); } });
      child.stderr.on("data", (b) => { if (err.length < 2000) err += b.toString(); });
      child.on("error", () => finish(Error("Helper macOS tidak dapat dijalankan")));
      child.on("close", () => {
        try {
          const value = JSON.parse(out.trim());
          if (!value.ok) finish(Error(value.error || "Kontrol macOS gagal"));
          else finish(undefined, value.value);
        } catch {
          // -1743: the user has not allowed ABUD to control System Events (Automation permission).
          finish(Error(/-1743|not allowed|tidak diizinkan/i.test(err)
            ? "macOS belum mengizinkan ABUD mengontrol System Events. Buka System Settings → Privacy & Security → Automation."
            : "Kontrol macOS gagal. Periksa izin Accessibility untuk ABUD OS."));
        }
      });
    });
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}
