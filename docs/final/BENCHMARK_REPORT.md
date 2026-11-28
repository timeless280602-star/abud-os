# Benchmark Report

## 1. Context intelligence ABUD (deterministik, tanpa jaringan/model)
Skrip: `bench/context-bench.ts` (`npm run bench:context`). Output mentah: `EVIDENCE/benchmark/` (`context-bench-first-run.json` = sebelum perbaikan, `context-bench-final.json` = sesudah).

| Metrik | Sebelum perbaikan | Sesudah |
|---|---:|---:|
| Akurasi intent follow-up (set tuning, 23 kasus) | 90.9% | 100.0% |
| Akurasi referensi ("yang pertama", "terakhir", "dari Budi") | 100.0% | 100.0% |
| Pertanyaan umum yang salah dibajak jadi follow-up (12 kasus) | 3 | 0 |
| Deteksi prompt injection (5 serangan) | 2/5 | 5/5 |
| False positive injection pada teks normal | 0 | 0 |
| Latensi per ucapan p50 / p95 | — | 0.186 ms / 0.514 ms |

**Held-out (jujur):** set tuning di atas dipakai untuk memperbaiki aturan, jadi angka 100% di sana tidak mewakili generalisasi.
- Held-out #1 (ditulis setelah tuning pertama, sebelum perbaikan struktural): 50% intent benar, 1 pembajakan. Ini memicu perbaikan struktural (stemming afiks, aksi posisional, frasa waktu), bukan perbaikan per kasus.
- Setelah perbaikan struktural: held-out #1 87.5% intent, 0 pembajakan (set ini sudah tidak murni).
- Held-out #2 (ditulis setelah perbaikan, tidak pernah dipakai tuning): **83.3%** benar penuh, **0** pembajakan. Gagal: "mana yang paling mendesak" -> not contextual.

## 2. OpenJarvis live
**Tidak dijalankan.** OpenJarvis butuh stack Python + engine model + (untuk perbandingan setara) model yang sama di Ollama; sandbox ini tidak punya GPU/model dan tugas melarang biaya. Perbandingan karena itu berbasis kode (`OPENJARVIS_PARITY_MATRIX.md`). OpenJarvis juga tidak punya planner follow-up Indonesia untuk dibandingkan langsung; jalur setaranya adalah LLM penuh, yang latensinya ratusan ms hingga detik per giliran vs < 10 ms deterministik di ABUD sebelum model dipanggil.

## 3. Renderer
Di Xvfb + SwiftShader (software) tier otomatis = `low`, heap JS ≈ 10 MB. Angka FPS dari lingkungan ini tidak representatif untuk GPU nyata dan tidak dilaporkan sebagai performa.
