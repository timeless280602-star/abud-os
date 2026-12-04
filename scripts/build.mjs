import { build } from "esbuild";
import { copyFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
// Build stamp: commit + time. A patch installer and the Mac permission check compare it.
let commit = "dev";
try { commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* not a git checkout */ }
const ABUD_BUILD = process.env.ABUD_BUILD || `${commit}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}`;
mkdirSync("dist-electron/python", { recursive: true });
for (const name of ["documents.py", "wake.py", "local_stt.py", "meeting_stt.py", "diarize.py", "dataset.py", "extract_text.py", "requirements-documents.txt"])
  copyFileSync(`python/${name}`, `dist-electron/python/${name}`);
writeFileSync("dist-electron/build.txt", ABUD_BUILD + "\n");
copyFileSync("electron/windows.ps1", "dist-electron/windows.ps1");
copyFileSync("electron/macos.js", "dist-electron/macos.js");
copyFileSync("electron/local-tts.ps1", "dist-electron/local-tts.ps1");
// RC35: llama.cpp engine for offline AI, built on CI into vendor/llama/<platform-arch>/ (absent in dev builds).
if (existsSync("vendor/llama")) cpSync("vendor/llama", "dist-electron/llama", { recursive: true });
await build({
  entryPoints: ["electron/main.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["electron"],
  define: { __ABUD_BUILD__: JSON.stringify(ABUD_BUILD) },
  outfile: "dist-electron/main.cjs",
});
await build({
  entryPoints: ["electron/preload.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["electron"],
  outfile: "dist-electron/preload.cjs",
});

await build({
  entryPoints: ["src/phone.ts"],
  bundle: true,
  platform: "browser",
  format: "iife",
  outfile: "dist/phone.js",
});
