# Test Results (2026-11-28, Linux x64, Node 22)

| Suite | Hasil | Log |
|---|---|---|
| Vitest (80 file) | **227/227 lulus** | `EVIDENCE/vitest-final-verbose.log` |
| TypeScript `tsc --noEmit` | 0 error | `EVIDENCE/typecheck-final.log` |
| Harness private-workspace | 12/12 | `EVIDENCE/harness-final.log` |
| Harness release-audit | 17/17 | idem |
| Harness direct-execution | 93/93 | idem |
| Harness workspace-ui | 8/8 | idem |
| Baseline sebelum perubahan | lihat `EVIDENCE/baseline/` | |
| Smoke aplikasi Electron (dev build) di Xvfb, 18 screenshot, console bersih | Lulus | `EVIDENCE/screenshots/` |
| Smoke build Linux terpaket (`linux-unpacked`) jalan 25 detik tanpa crash | Lulus | — |
| Benchmark konteks | lihat `BENCHMARK_REPORT.md` | `EVIDENCE/benchmark/` |

Test baru: `tests/intel-core.test.ts`, `tests/orchestrator.test.ts`, `tests/core3d.test.ts` (termasuk regresi temuan benchmark dan pemilihan voice macOS).

## Mock vs live (jujur)
- Gmail/Google, Ollama, dan Groq di test memakai **mock/stub**. Tidak ada kredensial pengguna di sandbox.
- Screenshot 00 memperlihatkan startup nyata: tanpa perangkat mikrofon, aplikasi masuk state error ("Requested device not found") — dibiarkan sebagai bukti apa adanya.
- Follow-up "ringkas dong" di screenshot 06 berjalan nyata di aplikasi, dalam mode tanpa AI karena Ollama tidak ada di sandbox.

## Belum diverifikasi (butuh perangkat bara)
1. "Bud, cek email gue" → "bacain yang pertama" → "ringkas" → "simpan ke docs" dengan akun Google asli.
2. Percakapan suara hands-free dengan mikrofon asli + TTS Drama 3.
3. Ollama lokal dengan model nyata (router, tool loop, jawaban model).
4. Installer Windows Portable/Setup di Windows asli; DMG di Mac Intel & Apple Silicon (izin mikrofon di bawah hardened runtime).

## Uji ketahanan / soak (2026-11-29, rc.13, Linux x64 + Xvfb)

`SOAK_ROUNDS=60 npm run test:soak` dengan model tiruan (bukan 9Router/Groq asli). Satu putaran = chat singkat; setiap 5 putaran tool yang menunggu izin Guardian (bergantian: disetujui di kartu jendela, ditolak, dijawab dari mode mini); setiap 10 putaran mode mini buka/tanya/tutup; setiap 15 putaran Emergency Stop + resume.

| Ukuran | Hasil |
|---|---|
| Putaran / giliran | 60 / 82, 0 gagal, 0 izin tertinggal, 1 jendela tersisa |
| Heap main (awal → akhir) | 11,5 → 14,9 MB; pertumbuhan kuartal akhir vs kuartal awal 0,4 MB |
| Heap renderer (awal → akhir) | 7,6 → 9,0 MB; pertumbuhan 0,5 MB |
| Handle aktif / listener jendela / node DOM | 1 → 1 / 6 → 6 / 286 → 287 |
| p95 waktu | chat 33 ms, izin 417 ms, mode mini 423 ms, Emergency 40 ms |
| Black Box | 12 catatan, rantai hash utuh |

Laporan mentah: `soak-report-rc13.json`. Batas yang membuat tes gagal: pertumbuhan heap ≥ 40 MB, listener/handle/DOM bertambah, giliran hilang, izin tertinggal, rantai hash putus, p95 chat ≥ 5 dtk. Belum diuji: berjam-jam di Mac/Windows nyata dengan model dan suara asli.

## RC14 Command Replay (2026-11-29, Linux/X11, mock model)
- `tests/command-replay.test.ts`: 8 tests (parsing, slots, fill limits, no template injection, store limits, tampered file rejected, file mode 600).
- `npm run test:cloud-agent`: a successful create_note turn saved as "belanja", replayed with a new value without a model call, Black Box via "replay belanja", list with run count, Shadow Run simulation, Guardian level 0 asks and a refusal stops the step, delete.
- vitest 932/933 (the one known markitdown docx environment failure), all `scripts/*-test.cjs` harnesses, `test:desktop`, `test:mini` pass.

## RC15 SENTINEL (2026-11-29, Linux/X11, local HTTP servers)
- `tests/sentinel.test.ts`: 13 tests (request parsing and URL safety, down after 2 failures, single recovery, certificate warning and re-arm, per-rule intervals, real HTTP probes: 200, 503, redirect not followed, timeout, refused, abort).
- `npm run test:cloud-agent`: "pantau server <url> tiap 2 menit" checks at once (HTTP 200 with time), duplicate refused, a 404 site from the Inbox form reported failing, "status situs" lists both.
- `npm run test:sentinel` (about 3 minutes): the real 30 s monitor timer reported the server down after 2 failed checks (150 s) and its recovery, both in the Inbox.
- One-off probe of https://github.com/ from the cloud container: HTTP 200, 70 ms, certificate days read (26). This container's network goes through a TLS-inspecting proxy, so the days shown are the proxy's certificate, not GitHub's. Not checked: a real site's own certificate from a home PC, and notifications on a real Mac or Windows PC.

## RC16 PULSE (2026-11-29, Linux, mock model)
- `tests/pulse.test.ts`: 4 tests (rate limit, buffer cap, invalid samples dropped, fresh line after a closed panel, AI median/p95/tokens per second from measured calls only, empty state).
- `npm run test:cloud-agent`: Mission Control draws live CPU/RAM/ABUD-memory lines, AI median from the measured mock calls, and both SENTINEL sites with state text; a screenshot was checked by eye.

## RC17 FORGE (2026-11-29, Linux, mock model)
- `tests/forge.test.ts`: 5 tests (draft and install commands, SKILL.md extraction with name and license clean-up, Skill Guardian flags a secret-asking draft).
- `npm run test:cloud-agent`: "buatkan skill untuk …" drafted a SKILL.md with no tools offered (not even the delegation tool), "pasang skill ini" showed the PC confirmation and installed a text-only skill, a second install was refused, and a chat without a draft explains how to start.
- Not checked: the quality of a real model's draft, and using the skill (`/skill`) needs a local model.

## RC18 GHOST MODE (2026-11-29, Linux, mock model)
- `tests/ghost.test.ts`: 6 tests (local vs internet hosts incl. look-alikes such as localhost.evil.com and 172.32.x, schemes, the fetch guard turns on and off live, chat commands, web tools and the browser skill group hidden).
- `npm run test:cloud-agent`: "mode hantu" turned it on with a note that no local AI is available, no cloud chat call reached the mock, `fetch("https://example.com")` and `shell.openExternal` were refused in the main process while a local address was not, the header switch turned it off, and cloud chat answered again.
- Not checked: other programs (Ollama, winget) are not covered by design; real Windows/macOS.

## RC19 CONTEXT SWITCH (2026-11-29, Linux, mock model)
- `tests/context-mode.test.ts`: 6 tests (commands incl. no clash with "mode mini"/"mode hantu", apply and restore, a hand-changed setting is kept, switching modes starts from the original values, stored state validation refuses unrelated keys such as guardianLevel).
- `npm run test:cloud-agent`: "mode rapat" then "gue mau main game dulu" changed the settings with a header chip, "mode normal" restored everything except `muted`, which was changed by hand, and the chip went away.
- Not checked end to end: OS notifications being held (the check is one function, `osNotifyAllowed`, used by the monitor and task notifications).

## RC20 Free phrasing (P1.2 first step, 2026-11-29, Linux)
- `tests/free-phrasing.test.ts`: 47 phrasings across Command Replay, SENTINEL, Ghost Mode, Context Switch, FORGE and mini mode, 13 of them ordinary chat that must not trigger a command; plus normalizer tests (slang, politeness, names with hyphens kept, run values kept as typed). Before this change 25 of the 39 positive phrasings first probed missed.
- `npm run test:cloud-agent`: "lagi rapat nih" and "rapatnya udah selesai" work through the real chat path.
- Known gap: "jalankan lagi belanja" (without the word "perintah") is not recognised on purpose, so "jalankan lagi spotify" is never mistaken for a saved command.
