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
