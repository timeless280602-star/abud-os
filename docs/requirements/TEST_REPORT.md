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
