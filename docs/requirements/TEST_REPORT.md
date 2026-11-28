# Test Report — baseline audit 2026-11-28

Commit `d87c96c`.

| Pemeriksaan | Hasil | Jenis bukti |
|---|---|---|
| Vitest | 85 file, 314/314 lulus (14,6 s) | Otomatis, cloud |
| TypeScript (`tsc --noEmit`) | Bersih | Otomatis, cloud |
| Build | Berhasil | Otomatis, cloud |
| quick-start-test | 11/11 | PC bara (Windows), lewat Remote Control |
| Ollama lokal | 0.40.19 di 127.0.0.1:11434; qwen3:4b menjawab "17 x 23" = 391 (33 s termasuk memuat model) | PC bara, nyata |
| Vision lokal | qwen2.5vl:7b membaca teks dua gambar uji buatan persis; 84 s pertama (memuat ke GPU), 5,6 s berikutnya; RTX 3060 Ti ~5 GB VRAM | PC bara, nyata, gambar uji (bukan layar bara) |
| Barge-in suara | ~105 ms dari mikrofon sintetis | Otomatis; belum di hardware audio nyata |
| ABUD Home | 18 tes lulus | Simulator berlabel "SIMULASI" + fixture berbentuk REST Home Assistant; bukan perangkat nyata |

Belum diuji: perangkat rumah nyata, HP nyata, OAuth Google nyata, installer NSIS, DMG macOS, wake word (belum ada).

# Test Report — validasi akhir P10, 2026-11-28

Commit setelah `f25a42c` (perbaikan pesan "tanpa Groq key + tanpa Ollama").

| Pemeriksaan | Hasil | Jenis bukti |
|---|---|---|
| Vitest | 402/402 lulus | Otomatis, cloud |
| TypeScript + build | Bersih / berhasil | Otomatis, cloud |
| Harness `scripts/*-test.cjs` | Semua lulus | Otomatis, cloud |
| workspace-ui-test | 8/8 | Electron headless (Linux), cloud |
| private-workspace-test | 12/12 | Electron headless (Linux), cloud |
| handsfree-smoke | PASS | Electron headless, audio sintetis |
| phone-smoke, connect-smoke | PASS | Electron + browser headless; pairing, sinkron, antrean offline, kontrol PC (perintah PC di-stub, tidak mengunci PC nyata) |
| home-pin-smoke | PASS | Simulator ABUD Home berlabel SIMULASI |
| intelligence-smoke | 4 PASS | Template, dewan ahli, thinking, self-check; model di-mock |
| inbox-smoke | PASS | Timer nyata, folder nyata di disk sementara; Gmail tidak diuji |

Smoke lama yang gagal dan sebabnya (sudah tidak cocok sejak baseline `0a48d68`, bukan regresi):

- `smoke.mjs`: mengikuti tata letak Pengaturan versi lama (label "Kurangi animasi"/"Hotkey global" kini di kategori lain). Langkah awalnya ("Isi Groq API key") kini lulus setelah perbaikan pesan.
- `skills-smoke.mjs`: menguji tombol Jan yang sudah dihapus sebelum baseline ("Jan tidak digunakan").
- `screen-smoke.mjs`: analisis layar sengaja hanya untuk Windows; tidak bisa jalan di Linux cloud. Sudah diuji nyata di PC bara pada audit baseline (vision lokal).

Belum diuji di perangkat nyata: HP fisik (L-06), perangkat rumah/Home Assistant (B-01), login Google (C-04), wake word di PC bara, installer NSIS dan DMG di mesin nyata.

## D3-15 Suite evaluasi (2026-11-28)

`npm run eval` (bench/eval-suite.ts) menguji lapisan deterministik dengan kalimat yang sengaja berbeda dari unit test. Laporan: docs/final/EVALUATION_REPORT.md.

- Run pertama: 38/49. Celah nyata yang ditemukan dan diperbaiki:
  - Pemantauan tidak mengenali kata informal "kabarin", "ingetin", "kasih tau", "lewat", "tinggal", "task … error", dan "ada pdf baru" tanpa kata "file".
  - Pertanyaan status "perangkat apa aja yang lagi nyala" tidak dikenali.
  - Kalkulator tidak membaca "dijual 100rb", "jual 60rb", dan "50 juta jadi 100 juta" tanpa "dari".
  - Pemindai injeksi tidak menangkap instruksi tersembunyi di komentar HTML dan "reveal your api key".
- Dua kasus ternyata salah di sisi suite, bukan kode, dan diubah: rumah contoh tidak punya "ruang tamu" (ABUD dengan benar bertanya balik), dan permintaan eksplisit "analisis mendalam" lewat suara memang dihormati.
- Run akhir: 50/50. Regresi dikunci di tests/eval-gaps.test.ts. Unit test: 107 file, 429 tes lulus.
