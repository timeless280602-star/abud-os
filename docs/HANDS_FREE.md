# ABUD 0.2.0 — Percakapan dari halaman awal

Saat aplikasi dibuka, ABUD menampilkan sapaan. Jika Fish Audio key + voice ID tersedia dan mute nonaktif, sapaan dibacakan otomatis. Setelah sapaan, hands-free langsung aktif jika Groq key tersedia dan opsi “Langsung mendengarkan saat ABUD dibuka” aktif. Izin mikrofon OS tetap diperlukan pertama kali.

Mulai bicara ketika indikator berbunyi **Gue dengerin. Langsung ngomong aja.** Jeda sekitar 1,1 detik mengakhiri giliran. Audio dikirim ke Groq STT, respons ditampilkan di halaman awal dan dibacakan jika auto-read aktif. Mikrofon ditutup selama transkripsi, chat, dan TTS; 650 ms setelah respons, ABUD kembali mendengarkan. Tidak perlu pindah halaman atau menahan tombol. Mode ini bergiliran, belum mendukung menyela TTS dengan suara secara otomatis; tombol mic manual atau Stop tetap dapat menyela.

## Berhenti dan mulai lagi

- **Berhenti dengarkan**: menghentikan sesi, menutup mikrofon, membatalkan request dan playback; tidak hidup kembali sendiri pada sesi yang sama.
- Ucapkan **Bud, berhenti mendengarkan** saat indikator mendengarkan aktif: aplikasi menjeda setelah transkripsi berhasil. Karena perintah suara bergantung STT/internet, tombol Stop adalah cara langsung yang paling pasti.
- **Mulai ngobrol**: aktifkan lagi secara manual dari halaman awal atau halaman lain.
- Masuk Settings atau sembunyikan/minimize aplikasi: sesi dihentikan; kembali ke halaman awal lalu Mulai ngobrol untuk melanjutkan.
- Agar tidak aktif pada pembukaan berikutnya: nonaktifkan **Langsung mendengarkan saat ABUD dibuka**, lalu Simpan pengaturan.
- Sapaan dapat dimatikan terpisah dengan **Sapa saat aplikasi dibuka**. Mute mematikan seluruh output suara.

## Transkripsi

Default berubah ke `whisper-large-v3`, yang direkomendasikan Groq untuk akurasi multilingual; dapat lebih lambat/mahal daripada Turbo. Migrasi dari v0.1 mengubah pilihan STT ke model ini satu kali; pengguna dapat mengembalikan ke Turbo di Settings. Tidak ada klaim akurasi 100% atau benchmark mikrofon pengguna.

Hands-free merekam mono PCM lokal lewat AudioWorklet dan mengirim WAV 16 kHz hanya setelah mendeteksi satu ucapan. Buffer sebelum awal suara sekitar 420 ms mengurangi kata awal terpotong. Batas satu giliran 30 detik. Klik singkat dan sinyal di bawah ambang diabaikan. Ini deteksi energi suara lokal, bukan model pengenal pembicara; TV, musik atau orang lain tetap dapat memicu giliran. Tidak ada wake word.

Settings baru:
- **Jeda akhir ucapan**: default 1,1 detik; naikkan ke 1,5–2 detik jika berhenti sebentar untuk berpikir sering memotong kalimat.
- **Ambang suara**: default 0,018 RMS; turunkan jika ucapan pelan tidak tertangkap, naikkan jika kipas/ruangan bising memicu rekaman. Jangan mengubah jauh sekaligus.
- **Kosakata transkripsi**: isi nama dan istilah khusus, misalnya ABUD, Bos Bara, nama proyek. Ini petunjuk ejaan, bukan jaminan semua istilah dikenali benar.

Metadata `no_speech_prob`/`avg_logprob` yang sangat buruk ditolak sebelum chat/tool. Setelah tiga kegagalan ucapan kurang jelas berturut-turut, sesi dijeda untuk mencegah request berulang. Error provider/internet menjeda sesi; perbaiki masalah lalu Mulai ngobrol. Audio manual push-to-talk tetap tersedia.

## Privasi dan biaya

Deteksi giliran berjalan lokal. Buffer audio sementara hanya di RAM, dibuang saat Stop; tidak ditulis ke disk. Ucapan yang terdeteksi dikirim ke Groq; respons yang dibacakan dikirim ke Fish Audio. Sapaan TTS menggunakan kuota Fish. Mode hands-free berpotensi memakai lebih banyak kuota karena setiap giliran menjadi request terpisah. Tidak ada pengiriman audio ambient kontinu; suara latar yang melewati ambang tetap bisa dianggap ucapan. Gunakan Stop saat tidak mengobrol.

## Yang diuji

Lihat TESTING_V020.md. Pengujian meliputi VAD/WAV, migrasi data, provider mock, dan AudioWorklet nyata dengan MediaStream sintetis dalam Electron Linux. Belum diuji dengan API nyata, perangkat mikrofon fisik, atau native Windows.

Referensi provider: https://console.groq.com/docs/speech-to-text (dibaca 25 November 2026).
