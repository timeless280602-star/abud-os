import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("dist-electron/python", { recursive: true });
for (const name of ["documents.py", "wake.py", "local_stt.py", "meeting_stt.py", "dataset.py", "extract_text.py", "requirements-documents.txt"])
  copyFileSync(`python/${name}`, `dist-electron/python/${name}`);
copyFileSync("electron/windows.ps1", "dist-electron/windows.ps1");
copyFileSync("electron/local-tts.ps1", "dist-electron/local-tts.ps1");
await build({
  entryPoints: ["electron/main.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["electron"],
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
