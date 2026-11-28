# ABUD Clipboard Intelligence — v1.0.0 RC1 Preview

Baseline: Undo & Recovery System source, 2026-11-28 11:15 WIB. No changes to preferences, API keys, voice, existing undo history or dependency manifests. Independent implementation inspired by the local-first approach; no upstream source copied.

## Use

1. Enable Tools, disable mobile pairing, resume if emergency-locked. Copy plain text (maximum 8,000 UTF-16 code units).
2. Type or speak one explicit command, for example `Bud, jelasin error yang baru gw copy`, `ringkas clipboard`, `terjemahkan clipboard ke bahasa inggris`, `perbaiki tulisan clipboard`, `tulis ulang clipboard`, `analisis kode clipboard`, `baca clipboard`, or `cek link clipboard`.
3. Confirm **Baca lokal** in the native dialog. Results appear in a separate native dialog. Select **Tutup** to leave clipboard unchanged or **Salin hasil** to replace plain text with the result. The chat stores only the command and a generic status; TTS speaks only the generic status, not clipboard content.
4. `/clipboard undo` or `urungkan clipboard` offers restoration of the last ABUD clipboard replacement, after confirmation and only if the clipboard still contains that result and no other formats. This is separate from the existing `/undo`. Emergency Stop, pairing and quitting clear the session undo record.

Slash commands: `/clipboard read`, `/clipboard summarize`, `/clipboard translate id` (default), `/clipboard translate en`, `/clipboard translate ar`, `/clipboard correct`, `/clipboard rewrite`, `/clipboard code`, `/clipboard error`, `/clipboard url`, `/clipboard undo`.

Read, URL inspection, copy and undo do not invoke an inference provider. AI tasks use verified installed Ollama models at loopback, no Groq fallback, no tool calling, and no historical context. If local inference is unavailable, configure Ollama using the existing setup UI. No new provider consent or billing changes. Existing voice-command transcription may still use the configured voice provider; do not dictate confidential data. URL inspection is structural only, never opens or fetches the URL and cannot certify site safety.

## Limits and safety

- No background clipboard monitoring. Clipboard content and result are not added to chat, activity logs, memory, or mobile dashboard. The last before/after pair is retained in RAM only until replaced, cleared, or restored. OS clipboard history/sync, Ollama and OS diagnostic behavior are outside this feature's control.
- A heuristic rejects common secrets and control characters, but cannot identify all credentials. Do not copy sensitive information. All clipboard operations remain local. No external app actions are authorized by clipboard text or AI output.
- Only plain-text replacement is supported. Rich-text, file and image formats are deliberately not overwritten. Clipboard comparison is best effort; Windows clipboard updates are not an atomic compare-and-swap. Do not copy unrelated material while confirming replacement.
- Native preview and text limits are intentional. No image/OCR, custom target-language support beyond ID/EN/AR, multi-step workflows, automatic paste, or persisted clipboard history in this preview.

## Verification

`node scripts/clipboard-test.cjs` runs 26 assertions/groups (including Electron 45 asynchronous adapter and cancellation checks) covering the parser, validation, prompt isolation, URL inspection, clipboard adapter recovery, and static routing/guard checks. `npm test -- --dir tests` also invokes this suite through Vitest. Real Windows clipboard formats, dialog presentation, live Ollama, voice interaction and full build are UAT requirements. The development environment had no cached project dependencies; full build was not run there.

## Installation

Use ABUD Updater v1.0 and select this ZIP with its manifest. Close ABUD completely, including tray, before applying. This patch targets the source state after rollback of the previous Clipboard Electron 45 update. The updater validates hashes, runs the build and tests, and packages the EXE. Keep the backup. Never bypass a hash conflict.
