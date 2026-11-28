# ABUD OS 0.2.0

Asisten desktop Windows 10/11 x64, UI merah neon dari referensi pengguna. React + TypeScript, Electron, Groq chat/STT, Fish Audio TTS. **AI memerlukan internet dan API key pribadi.** Source ini tidak berisi kredensial. Tidak ada integrasi Discord/musik/smart home atau wake word.

## Baru di 0.2.0

Sapaan startup, hands-free dari halaman awal, tombol Berhenti dengarkan, dan jawaban yang lebih ringkas/natural. Lihat `docs/HANDS_FREE.md` untuk pengaturan, privasi dan batasan. Sesudah update, key/voice/riwayat tetap memakai AppData ABUD OS yang sama. Default STT dimigrasikan ke Whisper Large V3 untuk mengutamakan akurasi; dapat diganti lagi di Settings.

Untuk membangun hanya portable (tanpa installer/Wine): `npm run dist:portable`.

## Jalankan dari source

Pasang Node.js 24 LTS x64 dan ekstrak ZIP ke folder milik pengguna (contoh `C:\Users\Nama\Projects\abud-os`). Buka PowerShell di folder yang berisi package.json:

```powershell
npm ci
npm run build
npm start
```

Untuk pengembangan: `npm run dev`. Jangan membuka `dist/index.html` langsung di browser: API desktop hanya tersedia dari Electron. Gunakan `npm run build` setelah mengubah source sebelum `npm start`.

## Buat installer dan portable Windows

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-windows.ps1
```

Perintah tersebut hanya melewati execution policy untuk proses skrip build ini. Tidak membutuhkan administrator untuk pemakaian aplikasi. Alternatif tanpa skrip: `npm ci`, `npm test`, `npm run dist:win`.

Hasil ada di `release/`: installer NSIS dan executable portable x64. Installer per-user, dapat memilih folder, shortcut desktop. Portable tetap menyimpan data di app data pengguna, bukan di sebelah EXE. Build tidak signed; sertifikat code signing tidak disertakan. Jangan mengganti ekstensi ZIP menjadi EXE. Workflow GitHub Actions Windows disediakan, tetapi belum dijalankan di akun pengguna.

## Setup Groq dan Fish Audio

1. Buka ikon Pengaturan. Isi Groq API key, simpan lalu tes koneksi. Tes ini memvalidasi autentikasi dan keberadaan model; chat perlu dites sendiri.
2. Model chat default `openai/gpt-oss-20b`; model transkripsi `whisper-large-v3`. Dapat diganti di Settings. Model chat pengganti harus mendukung streaming dan tool calling; matikan izin tool jika hanya mendukung chat.
3. Masukkan Fish Audio API key dan **voice reference ID** dari voice yang dapat diakses akun. Model TTS default `s2.1-pro-free`, dapat diubah sesuai akun/provider.
4. Simpan, lalu tekan tes koneksi & suara. Tes benar-benar melakukan TTS dan menggunakan kuota provider.
5. Izinkan mikrofon & muat perangkat; pilih input/output jika tersedia, simpan.
6. Setelah konfigurasi selesai, kembali ke halaman awal dan klik Mulai ngobrol; pembukaan berikutnya dapat langsung mendengarkan. Untuk mode manual, ketik pesan atau tahan tombol mikrofon sambil bicara, lalu lepas untuk mengirim. Maksimum 60 detik per rekaman. Hotkey default `Ctrl+Shift+Space` bekerja sebagai toggle: sekali mulai, sekali berhenti. Hotkey bisa diganti atau dikosongkan.
7. Saat merekam, playback sebelumnya dihentikan. Stop menghentikan request, audio, dan antrean. Hands-free menutup mikrofon saat aplikasi disembunyikan dan ketika sedang merespons.

Jangan kirim API key ke chat atau simpan di source. Kolom key tidak menampilkan kembali key tersimpan; kosong berarti mempertahankan. Gunakan tombol Hapus API key untuk menghapus keduanya.

## Fitur source

- UI komponen asli, orb SVG/CSS, state idle/listening/transcribing/thinking/speaking/executing/error; reduced motion dan fokus keyboard.
- Chat multi-turn dengan streaming, batas konteks 24 pesan/24.000 karakter, batas 4.096 token respons, stop, percakapan baru, histori, hapus, ekspor Markdown.
- Retry manual: kirim ulang pesan setelah error; tidak retry otomatis agar aksi tidak terulang diam-diam. Respons parsial disimpan dan ditandai terhenti.
- Audio push-to-talk MediaRecorder → Groq Whisper → chat → Fish Audio. Audio WebM/OGG/MP4 sesuai dukungan browser. Visualisasi audio diambil dari Web Audio analyser; garis diam berarti tidak ada audio, bukan gelombang simulasi.
- TTS respons panjang dibersihkan dari Markdown, dipecah maksimal 900 karakter, diputar urut. Request TTS per segmen selesai sebelum playback; bukan streaming PCM/WebSocket. Ada jeda antarsemen; tidak membacakan ulang segmen.
- Settings volume/mute hanya memengaruhi suara ABUD. Pemilihan output menggunakan `AudioContext.setSinkId` jika didukung.
- CPU dari selisih waktu CPU OS, RAM dari total/free memory; refresh 2 detik. Bukan monitoring proses khusus atau sensor suhu.
- Tool: waktu sistem, informasi PC, Notepad/Kalkulator, URL HTTP(S), folder allowlist, buat/cari/baca catatan. Tidak ada arbitrary shell, hapus file umum, shutdown, atau pengiriman pesan.
- Data lokal JSON atomik, single instance, tray, startup Windows opsional. Tutup normal keluar; opsi close-to-tray menyembunyikan jendela dan menghentikan operasi aktif.

## Batas keamanan dan privasi

Renderer sandbox, `contextIsolation=true`, `nodeIntegration=false`; preload hanya mengekspos method allowlist. Semua IPC divalidasi lagi di main, hanya main frame dari URL lokal aplikasi. Navigasi/window/webview diblokir. CSP menolak script eksternal. API dipanggil di main, endpoint tetap; model tidak bisa mengganti endpoint. Tidak ada renderer filesystem/shell API.

API key memakai Electron safeStorage/DPAPI di Windows. Tidak ada fallback plaintext. Pada Linux dengan backend basic_text, penyimpanan key ditolak. Enkripsi OS bukan perlindungan terhadap malware yang sudah berjalan sebagai pengguna yang sama. Chat, catatan, label folder, activity tidak dienkripsi.

Data: `%APPDATA%\ABUD OS\abud-data.json` (atau path Electron berdasarkan nama aplikasi pada mode dev). Rekaman/audio tidak ditulis ke disk. Hapus riwayat dan reset meminta dialog konfirmasi native. Activity hanya menyimpan nama/status ringkas, bukan key, prompt atau payload tool. Tidak ada log diagnostik berisi isi chat. Data rusak tidak ditimpa otomatis: backup file untuk pemulihan.

Pesan/konteks dan hasil tool yang relevan dikirim ke Groq. Audio rekaman dikirim ke Groq STT, teks respons yang dibacakan ke Fish Audio. Mematikan auto-read mencegah pengiriman respons ke TTS. Folder allowlist hanya boleh dibuka; aplikasi tidak membaca file di dalamnya. URL hanya dibuka di browser sistem, tidak mengambil kontennya. Model bisa salah memilih tool: nonaktifkan izin tool AI bila hanya ingin chat.

Aksi non-destruktif dalam allowlist berjalan ketika diminta; UI Activity menampilkan hasil aktual. Keberhasilan membuka URL hanya berarti OS menerima permintaan, bukan bukti situs terbuka/terbaca. Tombol penghapusan percakapan/catatan menggunakan konfirmasi native.

## Pemeriksaan

```powershell
npm run typecheck
npm test
npm run build
```

`npm run test:desktop` adalah smoke test Electron headless Linux, menggunakan data sementara dan flag `--no-sandbox` hanya pada test. Build pengguna tetap mengaktifkan sandbox. Lihat `docs/TESTING.md` untuk hasil, keterbatasan dan UAT Windows.

## Struktur

- `electron/main.ts`: lifecycle, IPC terotorisasi, registry dispatch, percakapan dan action OS.
- `electron/providers.ts`: Groq streaming/STT, Fish TTS, timeout dan cancellation.
- `electron/store.ts`: persistence atomik dan secret vault.
- `electron/actions.ts`: validasi dan definisi tool, batas konteks.
- `electron/preload.ts`: bridge minimal.
- `shared/contracts.ts`: schema IPC/settings dan tipe.
- `src/App.tsx`, `src/styles.css`: antarmuka dan alur state.
- `src/audio.ts`: rekaman, audio level, playback/cancel dan pemecahan TTS.
- `tests/`, `scripts/`: pengujian dan build.

## Referensi resmi yang diverifikasi 25 November 2026

- https://console.groq.com/docs/models
- https://console.groq.com/docs/tool-use/overview
- https://console.groq.com/docs/speech-to-text
- https://console.groq.com/docs/api-reference
- https://docs.fish.audio/developer-guide/getting-started/quickstart
- https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech
- https://www.electronjs.org/docs/latest/tutorial/security
- https://www.electronjs.org/docs/latest/api/safe-storage

Model/akses/kuota bisa berubah. Default diverifikasi dari dokumentasi, bukan diuji dengan key pengguna. Electron dipin oleh lockfile; API safeStorage sinkron tersedia pada Electron 45 namun deprecated dan perlu migrasi sebelum meningkatkan ke Electron 46.
