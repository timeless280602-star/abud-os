# Daftar yang perlu bara lakukan (RC35)

Semua ini butuh perangkat atau akun bara, jadi tidak bisa diuji di cloud. Kerjakan sekali di akhir.

## 1. Pasang patch RC35 (patch terakhir, sudah berisi semua RC sebelumnya)
- Windows: jalankan `ABUD-OS-Patch-Windows-x64.exe` (folder `INSTALLERS/PATCH`). Pengguna versi Portable perlu Portable baru.
- Mac (MacBook Air 2015, macOS 12): buka `ABUD-OS-Patch-macOS.dmg`, jalankan "Pasang Patch ABUD". Setelah patch, macOS bisa meminta izin mikrofon/aksesibilitas lagi.
- Cek label versi di pojok: **V1.0 RC35**. Cukup pasang patch RC35 ini; tidak perlu memasang patch lama dulu.
- Mulai RC35 daftar ini ada di dalam ABUD: Pengaturan → Uji Akhir. Tekan Berhasil / Gagal di tiap langkah, lalu "Buat Laporan Masalah" kalau ada yang gagal.

## 2. Bug Mac tanpa AI lokal (paling penting)
Di Mac, Groq Free Chat atau 9Router aktif, Tools aktif, Ollama tidak ada. Pengaturan → AI → "Agen cloud" menyala.
1. Ketik "eh bud, simpenin di notes ya: beli susu" → catatan benar-benar dibuat (cek tab Catatan), bukan dijawab "ucapkan perintah".
2. "tolong bukain Safari dong" → Safari terbuka.
3. "bukain Spotify" (kalau tidak terinstal) → ABUD bilang tidak ada dan menawarkan/membuka versi web; ada ringkasan "Langkah: ✗ …".
4. "ingetin aku 5 menit lagi minum air" → reminder dibuat.
5. "buka kalkulator" dan "buka notepad" → Calculator / TextEdit terbuka.
6. "kenapa tadi pakai cloud?" → muncul jejak keputusan.
Catatan: 9Router di 127.0.0.1 hanya ada di PC. Dari Mac, isi alamat LAN PC atau biarkan jatuh ke Groq.

## 3. Workspace proyek
1. "mulai proyek Coba ABUD" → "keputusan: warna merah hitam" → "langkah berikutnya: tes di Mac" → "checkpoint".
2. Tutup ABUD, buka lagi, ketik "lanjutkan proyek yang kemarin" → ringkasan berisi semua di atas.
3. "selesai: tes di Mac" → "proyek aktif apa" menampilkan "Sudah beres".

## 4. Guardian
1. Pengaturan → AI → Guardian: pilih Level 1. Minta "bukain Safari" → muncul dialog "ABUD Guardian". Tolak sekali, izinkan sekali.
2. "simulasikan: bukain Safari lalu catat belanja" → jawaban diawali "Shadow Run", tidak ada yang terbuka/tersimpan.
3. "black box" → daftar tindakan dan "Rantai hash utuh".
4. Kembalikan Guardian ke Level 3.

## 5. Paket P0 (sudah masuk RC5)
1. Status suara: Pengaturan → Suara menampilkan mesin yang benar-benar bicara (Fish / lokal) dan alasan yang jelas kalau Fish gagal (kuota, key salah).
2. Pengaturan → "Cadangan & update aman": buat backup manual, lalu pulihkan; catatan dan riwayat tetap ada. Tekan cek update.
3. Mac: ABUD bisa membaca jendela aktif dan mengetik ke aplikasi lain (macOS akan minta izin Aksesibilitas, tekan Izinkan).
4. Mac: alarm 2 menit lagi → alarm berbunyi.
5. Baca file Word (.docx) lewat ABUD → isinya terbaca.

## 6. Fitur baru RC5
1. Mac: ikon ABUD di menu bar ukurannya pas (tidak raksasa).
2. "riset: manfaat kopi untuk jantung" → kalau sumber beda angka, muncul bagian "Perlu dicek, mungkin bertentangan".
3. "buatkan dokumen Word ringkasan rapat" → file terbuka normal di Word/Pages (ABUD memeriksa file sebelum bilang selesai).
4. Tugas bertahap: "buka Safari lalu catat beli roti" → dua langkah jalan, ada ringkasan "Langkah:".

## 7. Persetujuan Guardian dari HP (baru di RC6)
1. Di PC: Pengaturan → Mobile → perangkat HP → nyalakan izin "Kontrol PC terbatas".
2. Di PC, set Guardian ke Level 0, lalu minta "simpenin di notes: beli roti".
3. Di HP: Menu → Persetujuan Guardian → muncul create_note. Tekan "Izinkan sekali" → dialog di PC menutup sendiri dan catatan tersimpan.
4. Ulangi dan tekan "Tolak" di HP → tidak ada yang tersimpan.
5. "black box" → baris terakhir menyebut "dijawab dari <nama HP>". Kembalikan Guardian ke Level 3.

## 8. Kesehatan skill (baru di RC7)
1. Pengaturan → Skill Library: tiap skill impor menampilkan "Siap di perangkat ini" atau alasan tidak didukung.
2. Impor SKILL.md dengan baris `os: windows`. Di Mac: muncul "Tidak didukung di perangkat ini: Hanya untuk Windows", dan `/skill nama ...` ditolak dengan alasan yang sama. Di PC Windows skill itu jalan.
3. Di Mac, tanya "skill apa saja yang bisa kamu pakai?" → kontrol jendela disebut tidak didukung di macOS.

## 9. Baca tulisan di layar (baru di RC8)
1. Pengaturan → nyalakan "Baca layar". Di Mac, izinkan ABUD OS di System Preferences → Security & Privacy → Screen Recording (macOS meminta sekali, lalu buka ulang ABUD).
2. Buka jendela dengan pesan error (atau dokumen apa saja), lalu ketik "bud, baca error di layar gue dong" → ABUD membaca tulisannya tanpa Ollama, juga di Mac.
3. Buka teks berisi "Password: coba123" atau nomor HP, lalu minta ABUD membaca layar → di jawaban, password dan nomor HP tampil disamarkan.
4. Catatan: OCR sudah diuji di Windows dan Mac sungguhan (macOS 15) lewat GitHub Actions, belum di macOS 12. Di Windows perlu bahasa yang punya OCR (English biasanya sudah ada).

## 10. Audio rapat (baru di RC9)
1. Di MacBook Air (macOS 12): buka Meeting Observer dan mulai. ABUD harus bilang audio sistem tidak tersedia di macOS 12 dan menyarankan mikrofon atau BlackHole. Itu benar, bukan bug.
2. Kalau ada Mac dengan macOS 13 atau lebih baru: mulai Meeting Observer saat rapat atau video berjalan, izinkan Screen Recording, lalu cek transkrip ikut menangkap suara lawan bicara.
3. Di Windows: Meeting Observer tetap seperti sebelumnya.

## 11. Approval Center di PC (baru di RC10)
1. Pengaturan → AI → Guardian, set ke "Level 0". Ketik "simpenin di notes: tes kartu". Kartu "Guardian menunggu izinmu" muncul di pojok kanan bawah jendela ABUD, dengan hitung mundur. Klik "Izinkan sekali": dialog sistem ikut menutup dan catatan dibuat.
2. Di bawah pengaturan Guardian ada tabel Black Box. Coba filter Disetujui / Ditolak, dan pastikan tertulis "Rantai hash utuh".
3. Kembalikan Guardian ke level semula.

## 12. Mode mini (baru di RC11)
1. Klik tombol MINI di atas (atau menu tray/menu bar "Mode mini", atau ketik "mode mini"). Jendela kecil muncul: di Mac di bawah ikon menu bar, di Windows di atas tray dekat jam. Laporkan kalau posisinya aneh.
2. Tanya sesuatu di mode mini. Jawaban muncul, dan jendela tetap di atas aplikasi lain.
3. Mac: dengan "Tutup jendela ke system tray" aktif (Pengaturan → Desktop & izin), tutup jendela utama (ABUD tetap jalan di menu bar). Lalu di mode mini minta "simpenin di notes: tes mini" dengan Guardian level 0. Kartu izin harus muncul di jendela mini, tidak tersembunyi.
4. Tombol ⤢ membuka jendela penuh, ✕ menutup mode mini.

## 13. Avatar mengikuti kejadian (baru di RC12)
1. Di layar utama (core/avatar terlihat), Guardian level 0, minta "simpenin di notes: tes avatar". Selama kartu izin terbuka, label core berubah jadi "Menunggu izinmu" dan partikel tertarik ke tengah. Setelah dijawab, kembali normal.
2. Tekan EMERGENCY STOP: core berhenti dan berlabel "Terkunci · Emergency Stop". Tekan RESUME untuk kembali.
3. Di MacBook Air 2015 perhatikan apakah animasi tetap lancar (kalau patah-patah, catat).

## 14. Ketahanan (baru di RC13)
1. Biarkan ABUD menyala seharian seperti biasa (chat, mode mini, sesekali izin Guardian). Kalau ABUD melambat, memakan memori besar (cek Activity Monitor / Task Manager), atau macet, catat kira-kira setelah berapa lama.
2. Mac: buka mode mini, tutup jendela utama ke menu bar, lalu tanya sesuatu di mode mini. Jawabannya harus tetap keluar (tidak terbatal).

## 15. Perintah tersimpan / Command Replay (baru di RC14)
1. Ketik "simpenin di notes: beli susu" dan tunggu catatannya jadi. Lalu ketik "simpan sebagai perintah belanja". ABUD harus menyebut isian "beli susu".
2. Ketik "jalankan perintah belanja dengan beli roti". Catatan baru berisi "beli roti" harus langsung jadi, tanpa menunggu AI.
3. Ketik "daftar perintah", lalu "simulasikan: jalankan perintah belanja dengan beli teh" (tidak ada yang tersimpan), lalu "hapus perintah belanja".
4. Kalau batas Guardian diset ke level 0, menjalankan perintah harus memunculkan kartu izin dulu.

## 16. Pantau situs dan server / SENTINEL (baru di RC15)
1. Ketik "pantau situs google.com". ABUD harus langsung menjawab dengan ✓ HTTP, waktu dalam ms, dan sisa hari sertifikat SSL.
2. Ketik "pantau situs alamat-yang-tidak-ada-123.com tiap 1 menit". Dalam sekitar 2–3 menit harus muncul notifikasi "Situs tidak bisa diakses" dan entri di Inbox.
3. Ketik "status situs", lalu hapus kedua pemantauan di Inbox → Pemantauan.
4. Kalau punya situs atau VPS sendiri, pantau itu juga dan biarkan ABUD menyala seharian.

## 17. Angka langsung / PULSE (baru di RC16)
1. Buka Mission Control. Di atas harus ada CPU PC, RAM bebas, Memori ABUD (garis bergerak tiap 2 detik) dan Kecepatan AI setelah kamu bertanya sesuatu.
2. Arahkan kursor ke salah satu garis: angkanya harus berubah sesuai titik.
3. Di MacBook Air 2015, perhatikan apakah ABUD terasa lebih berat saat Mission Control terbuka. Catat angka Memori ABUD setelah beberapa jam.

## 18. Buat skill sendiri / FORGE (baru di RC17)
1. Ketik "buatkan skill untuk merangkum notulen rapat jadi poin aksi". ABUD harus menampilkan rancangan SKILL.md (name, description, langkah).
2. Ketik "pasang skill ini". Harus muncul jendela konfirmasi "ABUD Forge" di PC; pilih Pasang. Skill harus muncul di Pengaturan → Skills.
3. Di PC Windows (ada Ollama): ketik "/skill <nama-skill> " lalu tempel notulen. Jawaban harus mengikuti langkah skill. Di Mac tanpa Ollama, langkah ini memang belum bisa.

## 19. Mode Hantu (baru di RC18)
1. Tekan tombol HANTU di atas. Tombol harus berubah jadi HANTU AKTIF.
2. Di PC Windows (ada Ollama): tanya sesuatu. ABUD harus tetap menjawab dengan AI lokal. Minta "cari berita hari ini": ABUD tidak boleh membuka internet.
3. Di Mac tanpa Ollama: ketik "mode hantu". ABUD harus bilang AI lokal tidak tersedia. Perintah lokal seperti "ingetin 5 menit lagi minum" tetap jalan.
4. Tekan HANTU AKTIF lagi (atau ketik "matikan mode hantu"). Chat cloud harus kembali normal.

## 20. Mode situasi (baru di RC19)
1. Ketik "mode rapat". Di atas harus muncul MODE RAPAT ✕, ABUD tidak bersuara, dan jawaban singkat.
2. Ketik "gue mau main game dulu" lalu main game sebentar. Di Windows (RTX 3060 Ti) cek apakah tampilan 3D ABUD diam dan tidak membebani GPU.
3. Klik MODE GAME ✕ (atau ketik "mode normal"). Suara dan tampilan harus kembali seperti semula.

## 21. Bahasa sehari-hari (baru di RC20)
Coba ketik dengan gayamu sendiri, misalnya: "lagi rapat nih", "rapatnya udah selesai", "pantau tokoku.com", "putusin internet abud", "jalanin perintah belanja pakai beli roti". Catat kalimat yang tidak dimengerti ABUD, nanti saya tambahkan.

## 22. Dari daftar lama yang masih tertunda
- HP fisik (pairing, chat jarak jauh), perangkat rumah, login Google, wake word, installer di mesin nyata.
- ABUD Server di PC (Docker + vLLM GPU) bila mau dipakai.

## RC21 (patch Windows tidak lagi gagal "File ABUD masih dipakai")
- [ ] Jalankan ABUD-OS-Patch-Windows-x64.exe biasa (tanpa klik kanan). Windows menanyakan izin administrator, klik Yes.
- [ ] Biarkan ABUD tetap terbuka saat patch jalan: patch harus menutupnya sendiri, lalu selesai dengan "Patch 1.0.0-rc.26 (…) terpasang."
- [ ] Centang "Buka ABUD OS sekarang": ABUD terbuka normal dan label kiri atas menunjukkan V1.0 RC26.
- [ ] Tutup ABUD lewat ikon tray → Keluar. Di Task Manager tidak ada lagi proses "ABUD OS" setelah beberapa detik.

## RC22 (paket Mac: empat fitur Windows kini ada di macOS)
- [ ] Mac: ketik "cek koneksi internet". Hasil menampilkan gateway, 1.1.1.1 dan DNS (alamat IP tidak ditampilkan).
- [ ] Mac: ketik "/apps list" lalu "buka aplikasi Calculator" dan "buka notepad" (harus membuka TextEdit).
- [ ] Mac: ketik "daftar jendela". Pertama kali macOS meminta izin **Aksesibilitas** dan **Automation (System Events)** untuk ABUD: izinkan di Pengaturan Sistem → Keamanan & Privasi → Privasi. Lalu buka TextEdit dan ketik "fokuskan jendela textedit". Ini belum pernah diuji di jendela Mac sungguhan, jadi paling penting di bagian ini.
- [ ] Mac: buka Calculator, minta ABUD "tekan tombol 7 di kalkulator". Dialog izin harus muncul dulu.
- [ ] Mac: "/vision read" lalu "/vision error" saat ada pesan error di layar. Jawaban harus menjelaskan error; kata sandi/token di layar harus tampil tersamar.

## RC23 (kalimat bebas tahap 2)
- [ ] Coba kalimat sehari-harimu sendiri, misalnya "internet gue lemot banget", "router gue nyambung ga", "aplikasi apa aja yang ada di laptop gue". Catat kalimat yang salah ditangkap atau tidak dimengerti.
- [ ] Coba juga pertanyaan biasa seperti "cara cek internet lemot gimana?". Ini harus dijawab sebagai obrolan, bukan menjalankan perintah.

## RC24 (memori portabel dan rapikan memori)
- [ ] Di PC: Pengaturan → Data Lokal → Memori portabel → Ekspor, pilih frasa sandi (minimal 8 karakter). Simpan file .abudmem.
- [ ] Pindahkan file itu ke Mac, lalu Impor dengan frasa sandi yang sama. Pratinjau menunjukkan jumlah yang akan ditambah; setelah impor, fakta dan proyek dari PC muncul di Mac, dan isi Mac yang sudah ada tidak berubah.
- [ ] Coba impor dengan frasa sandi salah: harus ditolak.
- [ ] Ketik "rapikan memori". ABUD membuat cadangan dulu lalu melaporkan apa yang dirapikan (atau "sudah rapi").

## RC25 (suara mulai sambil jawaban ditulis)
- [ ] Di PC dengan Ollama, nyalakan "Bacakan otomatis", lalu minta jawaban panjang ("ceritakan sejarah kota Bandung"). Suara harus mulai saat kalimat pertama selesai ditulis, bukan menunggu jawaban selesai. Kalau bisa, catat kira-kira berapa detik sampai suara pertama.
- [ ] Tekan Stop atau bicara di tengah pembacaan: suara harus berhenti.
- [ ] Di Mac (tanpa Ollama) bedanya kecil karena jawaban cloud datang sekaligus. Cukup cek suaranya tetap keluar normal.

## RC26 (Wake-on-LAN)
- [ ] Hanya kalau punya komputer kedua di jaringan yang sama: aktifkan Wake-on-LAN di BIOS/UEFI dan kartu jaringan komputer itu, catat alamat MAC-nya.
- [ ] Di ABUD: "/wol tambah PC kantor AA:BB:CC:DD:EE:FF" (ganti dengan MAC asli), matikan komputer itu, lalu "nyalakan PC kantor". Dialog izin muncul, lalu komputer itu harus menyala dalam beberapa detik.
- [ ] Pastikan "nyalakan lampu kamar" tetap ke rumah pintar, bukan ke Wake-on-LAN.


## RC28–RC34 (30 fitur pilihan bara)
Mac
1. Pengaturan → Skills: baris GPU Mac terisi (bukan "tidak tersedia").
2. Dari HP: tombol play/pause menjeda/memutar musik di Mac.
3. Kalau Upscayl atau Buzz terpasang di Applications: Skills mendeteksinya.

Kendali PC
4. "aplikasi apa aja yang jalan" → daftar. "tutup Notepad" → dialog konfirmasi → tertutup.
5. "klik di 200, 200" → dialog → mouse mengklik di situ (Mac: izinkan Accessibility).
6. Pengaturan → nyalakan "Izinkan perintah terminal". "/terminal dir" (Mac: "/terminal ls") → dialog berisi perintah utuh → hasil tampil. "/terminal shutdown /s" → ditolak.

Suara
7. Pengaturan → Data → rekam 3 contoh suara. Nyalakan "Hands-free: hanya dengar suara saya". Orang lain bicara → diabaikan; kamu bicara → dijawab.
8. Saat bicara panjang (Groq aktif), subtitle muncul sebelum kamu selesai.
9. Notulen rapat dari file rekaman 2 orang → ada label "Pembicara 1/2".

Agen
10. Pengaturan → Server MCP → nyalakan, salin perintah untuk Claude Code/Claude Desktop, lalu dari aplikasi itu tanya "pakai abud_status" → jawaban dari ABUD.
11. "buka Notepad lalu catat belanja susu" → kedua langkah dikerjakan (atau ABUD bilang langkah mana yang belum).
12. Mode chip: coba Cepat, Dalam, Lokal (Mode Hantu nyala), Otonom.

Memori & privasi
13. Buat 2 catatan yang menyebut "Pak Budi" dan "proyek Atlas". Tanya "apa yang kamu tahu tentang Budi" → ada Atlas dan sumber catatannya.
14. HP: Menu → Sinkron → "Yang ABUD ingat" berisi fakta memori.
15. Buka Bitwarden/KlikBCA/jendela Incognito, minta "baca layar" → ditolak dengan nama jendelanya. Tutup → berhasil.
16. Matikan Ollama (PC) ±10 menit → Inbox: "Ollama (AI lokal) tidak merespons". Nyalakan lagi → "kembali jalan". "cek status layanan" di chat.

Kamera
17. Pengaturan → Layar & Ketik → Izinkan kamera → Simpan. "Nyalakan kamera" (Mac minta izin kamera, izinkan) → "Foto & baca tulisan" pada kertas/struk → teks terbaca, kamera mati setelahnya.
18. PC dengan model vision Ollama: "Foto & jelaskan" dan "Amati 4 detik".

HP Android
19. Buka halaman ABUD di Chrome Android (sertifikat ABUD sudah dipasang) → menu ⋮ → "Instal aplikasi"/"Tambahkan ke layar utama".
20. Dari aplikasi lain (mis. Chrome), Bagikan → ABUD → teks muncul di kotak chat.
21. Izinkan notifikasi, kirim pesan, pindah ke aplikasi lain → notifikasi jawaban muncul.

Bot chat (butuh akun bara)
22. Telegram: @BotFather → /newbot → salin token ke Pengaturan → Bot chat → Simpan → kirim "/start KODE" ke bot → "Terhubung". Tanya sesuatu → dijawab. Dari akun Telegram lain → diam.
23. Discord: Developer Portal → New Application → Bot → Reset Token, nyalakan "Message Content Intent" → token ke ABUD → undang bot ke server mana pun → DM bot "pair KODE" → tanya sesuatu.

Masih butuh bara (kode sudah ada sejak rilis sebelumnya)
24. Wake word: Pengaturan → Suara → siapkan model Hey Jarvis, lalu ucapkan "Hey Jarvis" (Hey ABUD butuh model kustom).
25. Google: buat OAuth client di Google Cloud Console sesuai panduan di panel Google Workspace, lalu login.
26. Barge-in: saat ABUD bicara, potong dengan suara → ABUD berhenti. Catat kira-kira berapa cepat.

## RC35 (Uji Akhir, AI offline, mode hemat)
1. Pengaturan → Uji Akhir: langkah tampil satu per satu. Tekan Gagal di satu langkah dengan catatan, lalu "Buat Laporan Masalah": file muncul di Downloads dan tidak berisi API key.
2. Mac: Pengaturan → AI & Model → AI offline → Unduh Qwen2.5 1.5B (pakai Wi-Fi, sekitar 1,1 GB). Setelah selesai, pilih model itu.
3. Mac: matikan Wi-Fi, lalu tanya "apa itu fotosintesis?". Jawaban datang dari AI offline (Aktivitas mencatat "AI offline"). Catat kira-kira berapa detik jawaban pertama muncul.
4. Mac: tampilan 3D terasa ringan dan tidak patah-patah. Kalau masih berat, Pengaturan → Tampilan → kualitas Rendah.

