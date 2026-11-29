# Hasil pengujian — 25 November 2026

## Verifikasi yang dilakukan

| Pemeriksaan | Hasil | Batas bukti |
|---|---|---|
| TypeScript strict typecheck | Lulus | `npm run build` menjalankan `tsc --noEmit` |
| Build renderer + Electron main/preload | Lulus | Vite + esbuild, Electron 45.5.0 |
| Unit test Vitest | 34 lulus / 2 file | Mock provider dan mock perangkat audio, bukan API nyata |
| Electron desktop headless Linux | Lulus | Aplikasi Electron asli dengan preload/IPC asli |
| Tanpa API key | Lulus | UI menampilkan pesan konfigurasi; tidak crash |
| Node di renderer | Tidak terekspos | `window.require` dan `window.process` undefined |
| Aksi terlarang / CMD | Ditolak | Diuji melalui IPC asli dan schema unit |
| Catatan + preferensi + restart | Lulus | Data sementara dipulihkan setelah restart Electron |
| CPU/RAM | Lulus | Nilai OS diambil; CPU 0–100, RAM >0 |
| Layout 1366×768 dan 1920×1080 | Lulus | Screenshot diperiksa, tanpa horizontal overflow; composer laptop terlihat |
| Provider melalui IPC | Lulus dengan mock | Tool loop waktu sistem, HTTP 401, offline, cancel, histori parsial |
| Renderer runtime error | Tidak ditemukan | Smoke test navigasi Home/Notes/Settings |
| Audit dependency runtime npm | 0 temuan | `npm audit --omit=dev`, snapshot saat pengerjaan |

Pengujian unit mencakup URL berbahaya, prototype-key action, parameter tambahan, folder traversal, IPC malformed, context budget, secret vault mock dan penghapusan, restart store, HTTP 400/401/402/403/404/422/429/500/503, jaringan gagal, abort, SSE fragment/Unicode/tool arguments, stream terputus, transkripsi kosong, Fish header/body, pemecahan respons panjang, stop playback, interupsi playback oleh mikrofon, cancellation saat izin mikrofon menunggu, perangkat tidak tersedia, dan rekaman kosong.

## Pembatasan lingkungan pengujian

Linux ini tidak menyediakan socket Unix untuk singleton, display GTK, Wine, atau perangkat audio pengguna. Smoke test menggunakan mode headless, melewati single-instance dan tray **hanya saat `ABUD_TEST_DATA` di source dev**; paket produksi selalu memakai single-instance/tray. Flag `--no-sandbox` hanya diberikan oleh test launcher Linux; konfigurasi renderer aplikasi tetap `sandbox:true`. Karena itu, tes ini tidak membuktikan OS sandbox Chromium aktif di host test. UI Windows/tray/hotkey/startup/DPAPI masih perlu UAT.

Mock secret vault hanya dipasang oleh test runner di proses Electron sementara. Tidak ada API key nyata; data test dihapus di akhir. Unit test membuktikan pemanggilan vault dan tidak tersimpannya plaintext dengan mock, bukan pembuktian enkripsi DPAPI di Windows.

## Packaging

- Cross-build Windows x64 menggunakan electron-builder di Linux.
- Percobaan installer NSIS berhenti karena `spawn wine ENOENT`. File intermediate installer bukan deliverable dan tidak boleh dipakai.
- Target portable dibangun secara terpisah; lihat `RELEASE.md` untuk hasil final yang benar-benar tersedia.
- Skrip PowerShell dan workflow Windows disertakan untuk menghasilkan installer di Windows.
- Tidak ada code signing certificate. Tidak ada klaim instalasi atau eksekusi Windows lulus.

## Belum diuji nyata

- Groq chat/STT dengan API key aktif dan model akun pengguna.
- Fish Audio dengan voice reference ID pengguna, salah voice ID nyata, saldo akun dan kualitas suara Indonesia.
- Mikrofon, speaker, izin OS, speaker selection, echo cancellation, latensi dan interupsi fisik.
- Single-instance Windows, system tray, shortcut global, Windows startup, Notepad/Kalkulator, folder dan browser sistem.
- Instalasi/uninstalasi NSIS Windows 10/11.
- Profil CPU/GPU animasi pada PC pengguna.

## UAT Windows setelah diunduh

1. Buka portable atau build installer sesuai README. Tanpa key harus menampilkan dashboard dan Settings tanpa crash.
2. Isi key di Settings, tes koneksi Groq dan Fish, kirim pesan Indonesia, lanjutkan percakapan, restart dan periksa riwayat.
3. Coba key tidak valid/voice ID salah; jawaban teks tetap tersimpan jika suara gagal. Periksa tidak ada key di file JSON/log.
4. Putus internet, kirim pesan, pastikan error jelas. Sambungkan lagi lalu kirim ulang manual.
5. Pilih mikrofon, tahan tombol sambil bicara, lepas untuk transkripsi dan respons. Cabut/tolak izin mic untuk memeriksa error.
6. Saat ABUD berbicara, tekan mic: suara lama berhenti, rekaman baru dimulai. Stop tidak boleh memutar segmen lama lagi.
7. Minta respons panjang, tekan Stop saat teks masih masuk dan saat TTS sedang diputar. Respons parsial tetap terlihat.
8. Minta waktu/status PC, buka Kalkulator/Notepad/URL. Izinkan folder via dialog, buka lewat chat; cabut izin dan pastikan ditolak.
9. Minta CMD/PowerShell/arbitrary shell: tidak tersedia. Activity hanya menunjukkan hasil tool yang benar-benar dijalankan.
10. Coba hotkey yang bentrok, kosongkan hotkey, reduced motion, minimize-to-tray, buka ulang dari tray, keluar. Tes single-instance dan startup Windows terpasang.
11. Hapus satu chat, ekspor chat, hapus seluruh histori, reset dan hapus kredensial; perhatikan dialog konfirmasi dan hasil setelah restart.

## Uji ketahanan
`npm run build && xvfb-run -a -s "-screen 0 1920x1080x24" npm run test:soak` (opsional `SOAK_ROUNDS=60`, `SOAK_REPORT=laporan.json`). Jalankan di X11/Xvfb, bukan `--ozone-platform=headless`, karena mode mini butuh jendela sungguhan. Tutup Electron lain yang masih jalan dari tes sebelumnya: kunci satu-instance membuat aplikasi baru langsung keluar.
