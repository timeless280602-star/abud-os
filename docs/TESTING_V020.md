# Verifikasi patch 0.2.0 — 25 November 2026

- Typecheck strict dan build renderer/main/preload: lulus.
- Vitest: 49 tes / 4 file lulus.
- Electron Linux smoke: lulus; tanpa key, IPC, penolakan action, catatan/preferences/restart, CPU/RAM, layout 1366x768 dan 1920x1080, provider mock 401/offline/cancel/tool loop.
- Hands-free integration: lulus memakai AudioWorklet asli + MediaStream sintetis. Sapaan startup melakukan TTS mock, VAD memotong ucapan, upload WAV, transkripsi/chat/TTS mock ditampilkan di halaman awal, kembali mendengarkan otomatis. Stop melepas track dan tidak restart sendiri; masuk Settings menutup track.
- Migrasi v0.1 ke v0.2: lulus unit; key terenkripsi, chat dan catatan dipertahankan; preferensi baru diberi default.
- VAD: silence/noise rendah tidak dikirim, klik singkat ditolak, pre-roll dipertahankan, jeda pendek tidak membelah kalimat, batas 30 detik, ambang suara dan WAV 16 kHz diuji.
- STT: kosakata, bahasa Indonesia, WAV, metadata verbose dan penolakan confidence sangat rendah diuji menggunakan mock.
- Arsip patch: hash payload/base, penerapan ke ekstrak asli v0.1.0, penerapan ulang idempotent dan penolakan konflik diuji dengan verifier Python. Hasil rekonstruksi dibangun kembali.

Belum diuji: API live Groq/Fish, mikrofon/speaker fisik, akurasi dalam kebisingan nyata, native Windows, dan eksekusi skrip PowerShell di Windows. Tidak ada klaim benchmark akurasi ucapan. Skrip PowerShell disertakan dan diperiksa secara statis; verifikasi algoritme patch pada Linux bukan pengganti uji PowerShell native.

Mode headless tidak menjalankan tray atau single-instance dan memakai --no-sandbox hanya di test launcher Linux seperti versi sebelumnya. Produksi tetap memiliki sandbox renderer, tray, dan single-instance.

Tidak ada EXE baru dalam rilis ini; pengguna membangun portable Windows di PC sendiri sesuai PANDUAN_PATCH.md.
