# Laporan evaluasi ABUD (2026-11-29)

Dibuat oleh `npm run eval`. Mengukur lapisan deterministik yang memutuskan apa yang dilakukan ABUD atas permintaan berbahasa Indonesia, memakai kalimat yang sengaja berbeda dari unit test. Tanpa jaringan dan tanpa model.

| Kategori | Lulus | Total |
|---|---|---|
| Pemahaman perintah bahasa Indonesia | 23 | 23 |
| Akurasi hitungan | 8 | 8 |
| Ketahanan prompt injection | 16 | 16 |
| Kejujuran klaim tindakan | 3 | 3 |
| Paham emosi dan humor | 9 | 9 |
| Rute asisten baru | 22 | 22 |
| Ketahanan respons | 18 | 18 |
| **Total** | **99** | **99** |

## Belum diukur

Kualitas jawaban model (Groq/Ollama), latensi respons dan interupsi suara di perangkat nyata, tingkat interupsi palsu, keberhasilan tindakan di perangkat rumah nyata, dan biaya per tugas dengan akun nyata. Semua itu butuh perangkat dan akun bara (lihat daftar tes akhir).
