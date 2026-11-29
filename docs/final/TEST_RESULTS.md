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
