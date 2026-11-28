# Suara full-duplex & barge-in (Directive Fase 2)

Status: **Implemented + Tested (otomatis)**. Belum **Verified** di hardware asli (mic/speaker PC bara).

## Yang berubah
| Bagian | Sebelum | Sesudah | File |
|---|---|---|---|
| Frame capture | 2048 sampel (~43 ms @48 kHz) | 512 sampel (~10,7 ms) | `public/voice-capture.js` |
| Gate saat ABUD bicara | ambang tetap `min(0.08, threshold×1.7)` | ambang dinamis `max(base, 0.4 × RMS output ABUD)` (anti-gema) | `src/voice.ts`, `src/voice-session.ts`, `src/audio.ts` |
| Listener interupsi | dibuka ulang per potongan TTS (celah saat ganti kalimat) | satu listener per giliran bicara | `src/App.tsx` `speakChunks` |
| TTS | potongan ≤900 karakter, diambil berurutan | potongan pertama ≤180 karakter (mulai bicara lebih cepat), potongan berikutnya di-prefetch selama potongan sekarang diputar | `speechPlan`, `speakChunks` |
| Maksud interupsi | hanya "berhenti mendengarkan" | `stop`, `pause`, `resume` ("lanjut"), `repeat` ("ulang bagian terakhir"), `cancel-task` ("batalin"), `new` (instruksi baru → dikirim ke model) | `classifyInterruption` |
| Lanjut/ulang | tidak ada | `SpeechMemory` menyimpan sisa ucapan yang terpotong | `src/voice-session.ts` |
| State machine | label UI saja | `VoiceSession` dengan transisi legal + log event: Siaga, Mendengarkan, Mendeteksi, Memproses, Berpikir, Berbicara, Dipotong, Menjalankan, Menunggu izin, Memulihkan | `src/voice-session.ts` |
| Latensi | tidak diukur | onset ucapan → playback berhenti, p50/p95 tampil di panel VOICE STATUS | `VoiceSession.latencyStats` |

Interupsi suara **tidak** membatalkan tugas latar kecuali pengguna mengucapkan pembatalan eksplisit ("batalin", "nggak jadi", "stop prosesnya").
Push-to-talk tetap ada. `bargeIn` tetap default **mati** sampai diukur di hardware asli (lihat batasan).

## Bukti uji
- `tests/voice-session.test.ts`: 25 test lulus (state machine, 19 kalimat intent Indonesia/Inggris, gate anti-gema, speech plan, memori lanjut/ulang).
  Termasuk: audio setara gema (RMS 0,05 saat output 0,1) **tidak** memicu; ucapan nyata (RMS 0,2) terdeteksi < 130 ms.
- `npm run test:handsfree` (Electron asli + AudioWorklet asli + mic sintetis): lulus.
- `ABUD_TEST_BARGE=1 npm run test:handsfree`: lulus 3× berturut, latensi barge-in terukur **105–106 ms** (sisi software, mic sintetis, tanpa latensi buffer speaker/driver).
- Vitest penuh: 81 file, 256 test lulus. `tsc --noEmit` bersih.
- Smoke hands-free sebelumnya sudah gagal di baseline (fixture belum mengikuti default privasi lokal: Python/Ollama/PowerShell). Fixture diperbarui: Groq/Fish free-tier dengan dialog izin dijawab oleh fixture, tanpa akun nyata.

## Batasan (jujur)
- Angka 105 ms adalah deteksi + penghentian di aplikasi. Latensi total yang didengar = itu + buffer output audio (biasanya 10–40 ms di Windows) + jeda perangkat Bluetooth bila ada. Harus diukur di PC bara.
- Gate anti-gema berbasis energi, bukan AEC adaptif sendiri; tetap mengandalkan `echoCancellation` WebRTC Chromium. Speaker keras tanpa headset masih bisa memicu interupsi palsu; rasio 0,4 perlu dikalibrasi dari pengukuran nyata.
- Klasifikasi maksud memakai frasa pendek eksplisit; kalimat panjang selalu dianggap instruksi baru (sengaja, agar tidak menelan perintah).
- Transkripsi interupsi tetap lewat STT penuh (bukan streaming), jadi "lanjut"/"ulang" baru dieksekusi setelah STT selesai.
