# ABUD OS v0.3.0 — iPhone satu Wi-Fi

Fitur ini membuka halaman pendamping di Safari. PC menjalankan AI dan tindakan Windows; iPhone mengirim chat/rekaman serta memutar suara ABUD. Tidak perlu memasukkan API key di iPhone. Internet tetap diperlukan oleh PC untuk Groq/Fish Audio.

## 1. Siapkan PC

1. Pasang patch v0.3.0, jalankan `npm.cmd ci`, `npm.cmd test`, `npm.cmd run build`, lalu `npm.cmd start` dari folder source.
2. Buka Pengaturan. Pastikan Groq, Fish, voice reference ID, dan model TTS sudah benar. Jika sebelumnya sudah mengganti ke `drama-3`, pertahankan nilai itu. Patch tidak mengubah model tersimpan.
3. Hubungkan PC dan iPhone ke jaringan rumah yang sama. PC boleh memakai kabel LAN pada router yang sama. Hindari guest Wi-Fi yang memisahkan perangkat.
4. Di Windows: Settings → Network & internet → Wi-Fi/Ethernet → jaringan aktif → Network profile type → Private, untuk jaringan rumah yang lo percaya.
5. Buka panel **IPHONE / SATU WI-FI** dan klik **Aktifkan pairing iPhone**. Pembuatan sertifikat pertama bisa memerlukan beberapa detik. Pairing tidak aktif otomatis saat aplikasi dibuka.
6. Jika Windows Firewall meminta izin, izinkan pada jaringan **Private**, bukan Public.
7. Panel menampilkan alamat sertifikat, alamat HTTPS, sidik jari sertifikat, dan kode pairing. Jika ada beberapa alamat, pilih IPv4 adaptor Wi-Fi/Ethernet yang dipakai iPhone. Jalankan `ipconfig` di PowerShell untuk mencocokkan IPv4 Address jika perlu.

## 2. Pasang sertifikat di iPhone — sekali untuk PC ini

Safari memerlukan HTTPS yang dipercaya untuk akses mikrofon. Sertifikat dibuat khusus di PC lo. File private key tetap di AppData PC dan jangan dibagikan.

1. Di Safari iPhone, ketik **alamat sertifikat** yang ditampilkan PC, misalnya `http://192.168.1.8:3211/abud-ca.crt`. Angka ini contoh: pakai alamat aktual milik lo.
2. Izinkan unduhan profil jika diminta. Halaman HTTP ini hanya menyediakan sertifikat publik, bukan layanan chat.
3. Buka Settings/Pengaturan iPhone → General/Umum → VPN & Device Management/VPN & Manajemen Perangkat. Buka profil ABUD yang baru diunduh. Pada beberapa versi iOS, pintasan **Profile Downloaded/Profil Diunduh** muncul di layar utama Settings.
4. Buka detail sertifikat dan cocokkan sidik jari SHA-256 dengan yang ditampilkan di ABUD PC. Jangan pasang jika tidak cocok. Jika detail tidak menyediakan sidik jari yang bisa dibandingkan, transfer sertifikat dari PC lewat jalur pribadi yang lo percaya, bukan unduhan Wi-Fi publik.
5. Ketuk Install/Pasang dan masukkan kode sandi iPhone jika diminta.
6. Buka Settings → General → About/Mengenai → Certificate Trust Settings/Pengaturan Kepercayaan Sertifikat.
7. Aktifkan kepercayaan penuh untuk **ABUD Local Pairing ...** yang sesuai. Kepercayaan ini diperlukan untuk TLS lokal. Jangan aktifkan sertifikat lain yang tidak dikenal.
8. Jika Safari hanya mengunduh file tanpa menawarkan profil, buka file `abud-ca.crt` dari Files dan ikuti pemasangan. Jika tetap tidak muncul, kirim pesan error/layar yang muncul; jangan melewati peringatan HTTPS untuk mulai chat.

Sertifikat root berlaku 1 tahun. Sertifikat server berlaku maksimal 90 hari dan dibuat ulang setiap pairing diaktifkan; root tetap sama. Perubahan IP biasanya cukup dengan mematikan dan mengaktifkan pairing, lalu memakai alamat baru. Setelah root kedaluwarsa: tutup ABUD, cadangkan AppData, hapus hanya `phone-tls.json`, buka ABUD dan pasangkan ulang sertifikat baru; hapus profil ABUD lama di iPhone.

## 3. Hubungkan dan ngobrol

1. Buka **alamat HTTPS** dari PC di Safari, misalnya `https://192.168.1.8:3210`.
2. Halaman harus terbuka tanpa peringatan sertifikat. Jika tidak, cek langkah kepercayaan dan alamat IP.
3. Masukkan **kode pairing** dari panel PC, lalu ketuk **Hubungkan ke PC**. Kode ini rahasia; siapa pun yang memilikinya dan terhubung ke jaringan dapat memakai sesi ini.
4. Ketik `Halo Bud` untuk tes pertama. Jawaban dan riwayat tersimpan di PC.
5. Ketuk **Mulai ngobrol**, lalu **Allow/Izinkan** mikrofon. Ini satu ketukan untuk memulai sesi, bukan tekan-tahan untuk setiap kalimat.
6. Bicara, beri jeda sekitar 1,1 detik. ABUD mentranskripsi, menjawab, lalu mendengarkan lagi. Mikrofon iPhone ditutup saat pemrosesan/pemutaran agar tidak menangkap suara sendiri.
7. Ketuk **Stop** atau **Berhenti dengarkan** untuk menghentikan sesi. Perintah suara `Bud, berhenti mendengarkan` juga tersedia.
8. Coba `Buka kalkulator di PC` atau `Catat ide ini: ...`. Aksi tetap dibatasi oleh izin aplikasi; bukan akses shell bebas. Tool PC harus diaktifkan di Pengaturan untuk menjalankan tindakan lewat chat.
9. Jika suara tidak terdengar, periksa volume iPhone, pilihan **Bacakan jawaban**, dan pengaturan Fish Audio di PC. Chat tetap bisa dipakai tanpa Fish.
10. Opsional: Safari → Share/Bagikan → Add to Home Screen/Tambahkan ke Layar Utama. Mode ini tetap halaman web, bukan aplikasi iOS native.

## 4. Perilaku sesi

- Gunakan satu iPhone/satu tab per sesi. Menghubungkan tab lain membuka percakapan baru dan mengganti percakapan remote aktif.
- PC harus menyala dan ABUD harus berjalan. Jangan menutup aplikasi; boleh minimize. Sleep PC memutus koneksi.
- Selama mode iPhone aktif, chat/suara PC dijeda. Matikan pairing untuk memakai percakapan PC kembali.
- Saat iPhone dikunci atau Safari masuk latar belakang, mikrofon berhenti. Kembali ke halaman lalu ketuk Mulai ngobrol. Tidak menjanjikan mendengarkan di background, panggilan Siri, atau wake word.
- Tombol **Putuskan perangkat ini** menghapus kode dari halaman itu. Untuk mencabut akses semua perangkat, klik **Matikan pairing & cabut akses** di PC. Mengaktifkan ulang menghasilkan kode baru.
- API key tetap di PC. Chat dan audio diproses oleh provider cloud sesuai pengaturan. Hanya akses jaringan lokal; tidak membuat tunnel internet atau port forwarding.

## 5. Jika halaman tidak terbuka

- Cek PC/iPhone satu router, IP benar, ABUD aktif, serta mode pairing masih menyala.
- Matikan sementara VPN yang menghalangi LAN jika lo memakai VPN; jangan ubah konfigurasi router internet.
- Guest Wi-Fi/AP isolation dapat memblokir perangkat satu sama lain: pindahkan ke Wi-Fi utama.
- Jika Firewall belum memberi izin, jalankan PowerShell **sebagai Administrator** dan gunakan aturan terbatas berikut hanya untuk jaringan rumah Private:

```powershell
New-NetFirewallRule -DisplayName "ABUD Companion LAN" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3210,3211 -Profile Private -RemoteAddress LocalSubnet
```

Untuk mencabut aturan setelah tidak digunakan:

```powershell
Remove-NetFirewallRule -DisplayName "ABUD Companion LAN"
```

- `EADDRINUSE`: port 3210 atau 3211 sedang dipakai. Tutup instance ABUD lain/program yang memakai port; jangan mematikan proses yang tidak dikenal.
- Pairing tidak valid: salin kode sesi terbaru. Kode lama tidak berlaku setelah pairing dimatikan.
- Jika membatalkan integrasi permanen: matikan pairing, hapus profil ABUD di Settings iPhone → General → VPN & Device Management, dan cabut aturan Firewall yang dibuat khusus tadi.

## Batas pengujian

Diuji otomatis dengan HTTPS nyata, verifikasi rantai sertifikat dan SAN IP, token/same-origin, serta UI mobile dalam Chromium/Electron dengan provider dan mikrofon sintetis. Belum diuji pada Safari iPhone fisik atau jaringan Windows milik lo. Instalasi sertifikat, izin Safari, Firewall Windows, speaker/mikrofon nyata, dan panggilan API akun lo perlu uji di perangkat.

Referensi resmi: https://support.apple.com/en-us/102390 dan https://webkit.org/blog/7763/a-closer-look-into-webrtc/
