# ABUD Mobile Companion — Android dan iPhone/iPad

Gunakan ABUD di PC melalui Chrome Android atau Safari iOS/iPadOS. Tidak ada APK/IPA atau akses ke isi HP. Satu sesi remote aktif; membuka tab kedua mengganti chat aktif. PC harus menyala, ABUD berjalan, HP dan PC berada pada jaringan privat yang sama. Mode pairing menjeda percakapan PC dan antrean pekerjaan otomatis sampai pairing dimatikan.

1. Buka Pengaturan ABUD → MOBILE COMPANION / SATU WI-FI → Aktifkan pairing HP. Gunakan alamat IP adaptor jaringan rumah yang benar. Windows Firewall: izinkan hanya jaringan Private.
2. Unduh sertifikat publik CA dari alamat di ABUD. Lebih aman transfer file melalui USB atau jalur pribadi terpercaya. Verifikasi sidik jari SHA-256 terhadap tampilan PC sebelum memasangnya. Jangan percaya sertifikat dari pihak lain. Sertifikat CA lokal memperluas kepercayaan perangkat; hapus setelah tidak digunakan. Private key tetap di PC.
3. Android: cari 'Install a certificate' / 'Instal sertifikat' di Pengaturan → Keamanan dan privasi → Enkripsi dan kredensial. Pilih **CA certificate**, lalu file abud-ca.crt. Lokasi menu berbeda menurut Android/OEM. Chrome harus membuka halaman tanpa peringatan TLS; jika gagal, jangan abaikan peringatan.
4. iPhone/iPad: ikuti PANDUAN_IPHONE.md untuk instal profil dan aktifkan kepercayaan sertifikat root. Jangan abaikan peringatan TLS.
5. Buka alamat HTTPS yang tampil pada PC. Masukkan kode pairing. Jangan bagikan kode. Coba chat teks dahulu, lalu Mulai ngobrol dan izinkan mikrofon. Browser tanpa Web Audio/AudioWorklet tetap dapat chat teks. Suara gagal tidak boleh menghalangi pengiriman chat.
6. Contoh: 'Halo Bud', 'Buka kalkulator di PC' (jika tool dan izin aktif). Tidak semua tool desktop tersedia di remote. Tidak ada akses bebas ke file, kalender, screenshot atau kontrol UI Automation dari HP pada patch ini.
7. Matikan pairing di PC untuk mencabut semua token, bukan hanya menutup tab. Hapus CA ABUD dari pengaturan kredensial jika tidak dipakai lagi. Tidak ada port forwarding atau akses seluler dari luar LAN. Voice berhenti saat halaman masuk background; buka kembali lalu ketuk Mulai ngobrol.

Referensi instal CA Android: https://support.google.com/pixelphone/answer/2844832
Referensi trust iOS: https://support.apple.com/en-ie/102390

UAT: Chrome Android (POCO/HyperOS atau perangkat lain) dan Safari iPhone: pairing, chat teks, mic izin/ditolak, TTS, perintah PC yang diizinkan, pencabutan token, background dan reconnect. Belum diuji pada HP nyata.
