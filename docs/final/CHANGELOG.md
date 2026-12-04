# Changelog

## 1.0.0-rc.35 (2026-12-04, Asisten Uji Akhir, AI offline di Mac, mode hemat, uji otomatis aplikasi jadi)
- Asisten Uji Akhir: Pengaturan → Uji Akhir. Daftar uji akhir (DAFTAR_TES_AKHIR_BARA.md) tampil satu langkah demi satu, hanya yang cocok untuk Mac atau Windows, dengan tombol Berhasil / Gagal / Lewati dan catatan. Jawaban tersimpan di komputer ini.
- Laporan Masalah: satu tombol membuat file teks di folder Downloads berisi versi, perangkat, pengaturan aman, status layanan, aktivitas dan Black Box terakhir, serta langkah yang gagal. API key, token, email dan nomor HP dibuang sebelum file ditulis.
- AI offline tanpa Ollama: Pengaturan → AI & Model → AI offline. Unduh Qwen2.5 1.5B (sekitar 1,1 GB) atau 0.5B (sekitar 0,5 GB) hanya setelah kamu menekan Unduh; checksum dicek dengan yang diterbitkan Hugging Face. Dipakai hanya kalau AI cloud tidak bisa dihubungi dan Ollama tidak ada. Teks saja, tanpa alat. Mesin llama.cpp ada di dalam ABUD (dibangun di CI untuk macOS 12+, hanya CPU), jalan di 127.0.0.1, dan berhenti sendiri setelah 10 menit tidak dipakai.
- Mode hemat: Mac dengan grafis Intel lama (HD 4000–6000, Iris 5100/6100) dan 4 thread atau kurang, seperti MacBook Air 2015, otomatis memakai tampilan 3D ringan.
- CI: setiap patch kini dibuka sebagai aplikasi jadi di Windows dan macOS, lalu diuji chat, Uji Akhir, Laporan Masalah, dan (di Mac) satu jawaban offline sungguhan dari mesin llama.cpp di dalam aplikasi. RAM aplikasi diukur (batas 1200 MB).
- Belum diuji di PC/Mac bara.
## 1.0.0-rc.34 (2026-12-03, 30 fitur pilihan bara: RC28–RC34 dalam satu patch)
- Mac (RC28): pemakaian GPU Mac di panel Skills (ioreg, tanpa izin khusus), tombol play/pause dari HP di Mac, Upscayl dan Buzz dikenali dari folder Applications.
- Kendali PC (RC29): "aplikasi apa yang jalan", "tutup Spotify" (dialog konfirmasi; paksa tutup selalu minta izin), "klik di 500, 300" (Mac perlu izin Accessibility), dan terminal (mati bawaan; tiap perintah ditampilkan utuh dan minta persetujuan; perintah berbahaya seperti format disk, rm -rf /, shutdown, curl|sh selalu ditolak).
- Suara (RC30): subtitle muncul saat kamu masih bicara (tiap 2,5 detik lewat Groq, maks 8 kali per giliran; jawaban tetap dari rekaman utuh). "Hanya dengar suara saya" untuk hands-free setelah merekam 3 contoh suara (filter kenyamanan, bukan kunci keamanan). Notulen rapat diberi label "Pembicara 1/2/…" (perkiraan dari suara, bukan identitas).
- Agen (RC31): ABUD bisa dipakai aplikasi AI lain di komputer ini (Claude Desktop/Code, Cursor, VS Code) sebagai server MCP lokal; mati bawaan, hanya 127.0.0.1, wajib token, browser ditolak. Permintaan multi-langkah dicek apakah semua langkah sudah dikerjakan. Peran spesialis dipilih otomatis. Mode baru: Cepat, Dalam, Lokal, Otonom.
- Memori & privasi (RC32): "apa yang kamu tahu tentang Budi" menjawab dari hubungan orang/tempat/proyek di catatan dan memori, dengan sumbernya. Fakta yang ABUD ingat tampil di HP. Layar tidak dibaca saat aplikasi sandi, bank, OTP atau jendela browser pribadi terbuka (bisa ditambah kata sendiri). Pemantauan layanan tiap 5 menit (Ollama, 9Router, Groq, server MCP) dengan kabar di Inbox hanya saat mati/hidup lagi; "cek status layanan" di chat. Black Box menyimpan 3 arsip dan rantai hash tetap utuh setelah rotasi.
- Kamera (RC33): Pengaturan → Layar & Ketik → Izinkan kamera. "Foto & jelaskan", "Foto & baca tulisan", "Amati 4 detik". Foto dibaca di komputer ini saja (model vision Ollama lokal, atau OCR bawaan Windows/macOS bila tidak ada) dan tidak disimpan. Di Mac tanpa Ollama, ABUD hanya bisa membaca tulisan, bukan mengenali benda.
- HP Android (RC33): halaman companion bisa di-install ke layar utama, menerima "Bagikan ke ABUD" dari aplikasi lain (teks hanya mengisi kotak, kamu yang menekan kirim), dan memberi notifikasi saat jawaban datang ketika aplikasi di latar belakang.
- Bot chat (RC34): Telegram dan Discord. Bot terhubung keluar dari komputer (tanpa server, tanpa biaya), hanya menjawab akun yang memasangkan kode 6 angka, aturan sama seperti dari HP. Token disimpan terenkripsi keychain OS. WhatsApp tidak dibuat: API resmi butuh server publik + akun bisnis Meta, dan cara tidak resmi bisa membuat nomor diblokir.
- Tetap seperti sebelumnya, dengan alasan: Gemini langsung tetap mati (aturan tanpa biaya; Gemini bisa lewat 9Router). Wake word dan Google Workspace kodenya sudah ada sejak rilis sebelumnya dan tinggal disiapkan bara (model + mikrofon; OAuth Google).
- Semua di atas baru diuji otomatis (1289 tes unit, harness, evaluasi 99/99). Belum ada yang diuji di PC/Mac/HP bara.
## 1.0.0-rc.27 (2026-12-03, Full installer dengan API key bawaan)
- Workflow baru "Build full installer" (.github/workflows/full-installer.yml): satu installer penuh per OS dari commit ini, yaitu Windows Setup x64, macOS Intel, macOS Apple Silicon, dan macOS 12 Monterey Intel (Electron 43).
- API key diambil dari GitHub secrets (ABUD_KEY_GROQ, ABUD_KEY_ROUTER, ABUD_KEY_FISH, ABUD_KEY_GEMINI, ABUD_KEY_WEB, ABUD_KEY_JAN, ABUD_KEY_ABUD_SERVER, plus ABUD_ROUTER_URL, ABUD_ROUTER_MODEL, ABUD_FISH_VOICE_ID, ABUD_SERVER_URL) lalu ditanam di app saat build. Key tidak pernah masuk repo.
- Saat ABUD pertama jalan, key bawaan dipindah ke vault OS (keychain/DPAPI), hanya untuk slot yang masih kosong. Key yang diketik di Pengaturan selalu menang. Groq chat + Groq Whisper dan 9Router dinyalakan sekali; kalau dimatikan lagi di Pengaturan, tidak dinyalakan ulang.
- Repo ini publik, jadi installer yang berisi key wajib dikunci password (secret ABUD_INSTALLER_PASSWORD): Windows berupa self-extractor 7-Zip AES-256, macOS berupa DMG terenkripsi AES-256. Artifact disimpan 7 hari. Siapa pun yang memegang installer + password bisa mengambil key-nya, jadi jangan dibagikan.

## 1.0.0-rc.26 (2026-12-02, Wake-on-LAN, checklist audit diperbarui, tes dokumen)
- Wake-on-LAN (XDV-07): simpan komputer di jaringan rumah/kantor dengan "/wol tambah PC kantor AA:BB:CC:DD:EE:FF", lalu nyalakan dengan "nyalakan PC kantor" atau "/wol PC kantor". ABUD bertanya dulu di dialog, lalu mengirim paket Wake-on-LAN standar ke jaringan lokal (broadcast UDP port 9 dan 7). Tanpa program luar dan tanpa shell. "/wol" menampilkan daftar (alamat MAC disamarkan sebagian), "/wol hapus <nama>" menghapus.
- Daftar perangkat disimpan terenkripsi keychain OS (maks 20). Hanya dari ABUD desktop, tidak dari HP. "nyalakan lampu kamar" dan kalimat sejenis tetap ke rumah pintar, karena kalimat bebas hanya dipakai untuk nama yang sudah disimpan.
- Batas: komputer tujuan harus satu jaringan lokal dan Wake-on-LAN-nya aktif di BIOS/UEFI serta kartu jaringan. ABUD tidak bisa memastikan komputer itu benar-benar menyala. Paket terkirim sungguhan diuji di Linux (diterima 102 byte di port 9); belum diuji menyalakan komputer nyata.
- Checklist audit (docs/audit) diperbarui untuk RC4–RC26: 20 fitur berubah status (tabel "Pembaruan"), ringkasan dihitung ulang (Selesai 74,2% → 84,2%). Status ✅ tidak dinaikkan tanpa uji di perangkat bara.
- Tes dokumen: tes "buat dokumen lalu baca isinya" kini memakai aturan siap yang sama dengan aplikasi (MarkItDown butuh ekstra [docx]). Di lingkungan tanpa ekstra itu tes dilewati, bukan gagal; dengan ekstra terpasang, tes jalan dan lulus. Seluruh tes kini lulus.

## 1.0.0-rc.25 (2026-12-02, Suara mulai sambil jawaban ditulis)
- Streaming TTS (roadmap P1.6 / VOI-17): kalau "Bacakan otomatis" nyala, ABUD mulai membacakan kalimat pertama begitu kalimat itu selesai ditulis model, tidak lagi menunggu seluruh jawaban. Kalimat berikutnya menyusul, dan sisanya dibacakan setelah jawaban lengkap. Sebelumnya suara baru mulai setelah jawaban selesai, dan pengambilan suara bahkan menunggu antrean jawaban.
- Paling terasa di PC dengan Ollama (jawaban lokal mengalir kata per kata). Jawaban 9Router/Groq datang sekaligus, jadi di Mac tanpa Ollama bedanya kecil.
- Yang tidak pernah dibacakan saat mengalir: bagian berpikir model (&lt;think&gt;), blok kode, tautan, dan tag memori. Hasil perintah lokal dan jawaban berisi data privat tetap memakai jalur lama (suara lokal di perangkat). Kalau jawaban akhir berubah (misalnya ada catatan koreksi di depan), ABUD melanjutkan setelah kata terakhir yang sudah diucapkan, atau diam bila tidak cocok, supaya tidak mengulang atau mengucapkan hal yang salah.
- Stop dan interupsi suara (barge-in) menghentikan pembacaan yang sedang mengalir juga.
- Belum diukur di perangkat nyata: waktu sampai suara pertama perlu dicek bara di PC dengan Ollama.

## 1.0.0-rc.24 (2026-12-02, Memori portabel dan rapikan memori)
- Ekspor/impor memori (MEM-08): Pengaturan → Data Lokal → Memori portabel. Fakta yang kamu minta diingat, profil, dan catatan proyek disimpan ke satu file .abudmem yang dikunci frasa sandi pilihanmu (scrypt + AES-256-GCM). Memori di komputer ini dikunci keychain OS sehingga tidak bisa dipindah begitu saja; file ekspor inilah cara memindahkannya ke laptop lain. Riwayat chat tidak ikut.
- Impor hanya menambah: fakta dengan topik yang sama, nama, lokasi dan isian tunggal lain di komputer ini tidak ditimpa; isian daftar (minat, tujuan, fakta, proyek) digabung. Sebelum impor ada pratinjau jumlahnya, konfirmasi, dan cadangan data otomatis. Frasa sandi salah atau file yang diubah sedikit pun ditolak.
- Rapikan memori (MEM-09), tanpa AI sehingga jalan juga di Mac tanpa Ollama: percakapan proyek yang lebih dari 30 hari diringkas jadi satu catatan per proyek (berisi topik yang dibahas), catatan kembar digabung, langkah yang sudah selesai lebih dari 90 hari dibuang, isi profil yang dobel digabung. Keputusan proyek dan fakta yang kamu minta diingat tidak pernah dihapus. Jalan otomatis seminggu sekali (dua menit setelah ABUD dibuka), lewat chat "rapikan memori", atau tombol di Pengaturan. Selalu ada cadangan sebelum ada yang berubah, dan bisa dipulihkan di Pengaturan.
- "ekspor memori" di chat menunjukkan letak menunya, karena frasa sandi tidak boleh diketik di chat.

## 1.0.0-rc.23 (2026-12-02, Kalimat bebas tahap 2: maksud kalimat, bukan pola kata)
- Roadmap P1.2 langkah 2: ABUD kini menangkap maksud kalimat sehari-hari untuk 13 perintah lokal, tanpa AI dan tanpa internet (jalan juga di Mac tanpa Ollama dan saat Mode Hantu). Contoh: "internet gue lemot banget" → cek koneksi internet, "router gue nyambung ga" → cek gateway, "aplikasi apa aja yang ada di laptop gue" → daftar aplikasi, "apa aja yang lagi kebuka" → daftar jendela, "website gue down ga" → status situs, "jangan ganggu gue dulu, mau fokus kerja" → mode fokus, "mau mabar dulu" → mode game, "gue mau masuk zoom" → mode rapat, "udah selesai fokusnya" → mode normal, "abud lagi offline ga" → status Mode Hantu, "perintah yang gue simpen apa aja" → daftar perintah, "tadi abud ngapain aja" → Black Box.
- Cara kerjanya: kalimat harus pendek dan satu permintaan; pertanyaan "cara…", "apa itu…", "fungsinya apa", rekomendasi/harga, dan cerita masa lalu ("tadi rapat") tetap dianggap obrolan. Tiap perintah punya kata kunci wajib dan kata penolak, lalu kemiripan dengan contoh kalimat memilih yang paling cocok. Kalau ragu, ABUD tetap ngobrol seperti biasa. Hanya perintah yang membaca status atau mengubah pengaturan yang bisa dikembalikan; tidak ada yang menghapus, mengirim, membeli atau membuka kunci.
- Diuji dengan 177 kalimat (100 yang harus kena, 77 yang tidak boleh kena). Jujur soal akurasi: tiga putaran kalimat baru diukur dulu sebelum diperbaiki, hasil putaran terakhir 19/20 benar dan 3 dari 20 kalimat biasa salah tertangkap. Semua kasus itu sudah diperbaiki dan kini jadi tes regresi, tetapi kalimat yang belum pernah dicoba tetap bisa meleset. Setiap kalimat yang ditangkap tercatat di log aktivitas sebagai "Kalimat bebas" beserta perintah yang dipilih.

## 1.0.0-rc.22 (2026-12-02, Paket Mac: empat fitur Windows kini ada di macOS)
- Diagnosis jaringan di Mac: "/network internet", "cek koneksi internet" atau "cek kenapa ping gw tinggi" kini jalan di macOS. ABUD mem-ping gateway rumah dan 1.1.1.1 masing-masing 5 kali dan mengecek DNS, sama seperti di Windows. Tanpa izin khusus, tanpa mengubah pengaturan, dan alamat IP tidak ditampilkan.
- Integrasi aplikasi di Mac: "/apps list" dan "buka aplikasi Spotify" (juga Discord, OBS, Chrome, Edge, TextEdit, Calculator) mencari aplikasinya di /Applications, ~/Applications dan /System/Applications lalu membukanya. "Notepad" di Mac berarti TextEdit.
- Kontrol jendela di Mac: "daftar jendela", "fokuskan jendela safari", dan alat Computer Use (lihat jendela, baca tombol, fokus, tekan tombol) kini memakai Accessibility macOS untuk TextEdit, Calculator, Chrome, Edge, Safari, Finder, Word, Excel, PowerPoint dan VS Code. Setiap fokus dan tekan tombol tetap minta izin di dialog, isi kolom teks dan kolom kata sandi tidak pernah dibaca. Butuh izin Accessibility untuk ABUD OS.
- Analisis layar tanpa Ollama: di Mac (atau Windows tanpa model vision), "/vision read" membaca teks layar di perangkat dan menyamarkan kata sandi, token, NIK dan nomor rekening. "/vision describe" dan "/vision error" lalu mengirim TEKS yang sudah disamarkan itu ke 9Router/Groq untuk dijelaskan; gambar layar tidak pernah dikirim. Selalu ada dialog izin sekali, dan Mode Hantu mematikan bagian cloud-nya.
- Diuji di runner macOS asli (Intel dan Apple Silicon) lewat GitHub Actions: ping ke 1.1.1.1 dan DNS sungguhan berhasil (ping ke gateway runner tidak dibalas, jadi tampil sebagai tanpa balasan), aplikasi di /Applications ditemukan, dan keempat mode kontrol jendela menjawab dengan aman. Jendela Calculator/TextEdit yang dibuka di runner tidak terbaca karena runner tidak memberi izin Automation ke System Events, jadi baca tombol, fokus dan tekan tombol di jendela sungguhan belum teruji. Semua ini belum dicoba di MacBook Air 2015 milik bara.

## 1.0.0-rc.21 (2026-11-30, Patch Windows tidak lagi gagal "File ABUD masih dipakai")
- Penyebab utama: ABUD yang dipasang untuk semua pengguna (C:\Program Files\ABUD OS) butuh izin administrator untuk diubah, tetapi patch berjalan tanpa izin itu. Windows menolak, dan patch lama salah melaporkannya sebagai "File ABUD masih dipakai" walaupun ABUD sudah ditutup. Patch kini meminta izin administrator (Windows menampilkan pertanyaan Yes/No), dan kalau tetap tidak bisa menulis, pesannya jujur menyebut soal izin.
- Patch menutup sendiri semua proses ABUD: per nama beserta seluruh proses anaknya, lalu semua program yang berjalan dari folder ABUD. File baru ditaruh dulu di sebelah file lama, lalu ditukar. Kalau file masih dikunci (misalnya dipindai antivirus), patch mencoba lagi sekitar 45 detik sambil menutup ABUD lagi bila terbuka sendiri.
- Kalau tetap terkunci, patch menampilkan program yang masih memegang file dan menawarkan pemasangan otomatis saat Windows dinyalakan ulang. Versi lama tetap disimpan sebagai app.asar.sebelum-patch.
- "Buka ABUD OS sekarang" di akhir patch membuka ABUD sebagai pengguna biasa, bukan administrator.
- ABUD sendiri: saat keluar, Ollama yang dinyalakan ABUD, wake word, alarm dan skill Python kini dihentikan beserta proses anaknya (taskkill /T di Windows), dan ABUD memaksa keluar setelah 8 detik bila ada langkah penutupan yang macet, supaya tidak tertinggal proses yang mengunci file.

## 1.0.0-rc.20 (2026-11-29, Kalimat bebas untuk perintah lokal)
- Roadmap P1.2 (langkah pertama): perintah lokal kini mengerti bahasa sehari-hari. Kata gaul (simpenin, jalanin, ulangin, hapusin, nyalain, matiin, bikinin, udah, gak, gue/aku, kalo, pake, barusan, meeting) dan kata sopan/penutup (tolong, dong, ya, nih, deh, aja, dulu) diseragamkan sebelum dicocokkan. Contoh yang sekarang jalan: "simpen yang barusan jadi perintah belanja", "jalanin perintah belanja pakai beli roti", "pantau tokoku.com", "kabarin kalo tokoku.com down", "putusin internet abud", "lagi rapat nih", "rapatnya udah selesai", "pasang skill tadi ya".
- Isian yang kamu ketik (misalnya "pakai Beli Roti gak pakai gula") tetap persis seperti ditulis, tidak ikut diubah.
- Diuji dengan 47 kalimat (termasuk 13 kalimat biasa yang TIDAK boleh memicu perintah, misalnya "rapat jam berapa besok?" atau "pantau terus harga bitcoin"). Belum memakai klasifier embedding lokal; itu langkah berikutnya bila perlu.

## 1.0.0-rc.19 (2026-11-29, Mode situasi)
- CONTEXT SWITCH (roadmap CORTEX): satu perintah mengubah beberapa pengaturan sekaligus sesuai situasi. "mode rapat" (suara ABUD mati, jawaban singkat, tidak dibacakan), "mode fokus" (jawaban singkat, tidak dibacakan, animasi dikurangi), "mode game" atau "gue mau main game dulu" (tampilan 3D statis supaya GPU/CPU lega, suara mati). Di semua mode ini notifikasi sistem dari pemantau dan tugas ditahan, tetapi tetap masuk Inbox. Pengingat yang kamu pasang tetap berbunyi.
- "mode normal" mengembalikan pengaturan seperti sebelumnya, kecuali yang kamu ubah sendiri selama mode itu (ABUD menyebutkannya). Pindah dari satu mode ke mode lain selalu berangkat dari pengaturan asli. Mode yang aktif tampil di atas (MODE RAPAT ✕); klik untuk kembali normal. "mode apa sekarang" menampilkan statusnya.
- ABUD belum mendeteksi game atau rapat sendiri; mode dipilih oleh pemilik.

## 1.0.0-rc.18 (2026-11-29, Mode Hantu)
- GHOST MODE / Mode Hantu (roadmap CORTEX): satu saklar agar ABUD tidak memakai internet. Nyalakan dengan tombol HANTU di atas, chat "mode hantu", atau Pengaturan → AI. Selama aktif: chat cloud (9Router/Groq) mati, pencarian web, cuaca, membuka link dan skill browser disembunyikan dari AI, semua koneksi internet ABUD (fetch, halaman di jendela ABUD, membuka link) ditolak sebelum keluar, dan SENTINEL hanya mengecek situs di jaringan rumah (situs lain dilewati, tidak dianggap mati). AI lokal, perangkat di jaringan rumah, dan semua data di PC tetap jalan.
- Jujur soal batas: di Mac tanpa Ollama, chat AI tidak bisa menjawab selama Mode Hantu aktif (ABUD mengatakannya saat dinyalakan); perintah lokal tetap jalan. Program lain (misalnya Ollama mengunduh model) tidak ikut diblokir. "status mode hantu" dan "matikan mode hantu" tersedia di chat.

## 1.0.0-rc.17 (2026-11-29, FORGE: buat skill sendiri)
- FORGE (roadmap P3): ketik "buatkan skill untuk merangkum notulen rapat jadi poin aksi" dan AI menyusun SKILL.md (nama, deskripsi, langkah). Selama menyusun, AI tidak diberi tool apa pun. Lalu ketik "pasang skill ini" (atau "pasang skill <nama>"): ABUD mengambil rancangan terakhir di percakapan itu, memeriksanya dengan parser dan Skill Guardian yang sama seperti impor file, lalu meminta konfirmasi di PC sebelum memasang. Pemasangan dicatat di Black Box.
- Skill hasil Forge hanya panduan teks: tidak bisa memanggil tool, membuka file, atau memakai internet. Pakai dengan "/skill <nama> <permintaan>". Rancangan yang meminta password, API key atau akses lain ditolak Skill Guardian.

## 1.0.0-rc.16 (2026-11-29, PULSE: angka langsung)
- PULSE (roadmap P3): Mission Control kini punya bagian angka langsung, yaitu CPU PC, RAM bebas, dan memori yang dipakai ABUD sendiri (semua proses Electron). Ketiganya digambar sebagai garis beberapa menit terakhir; arahkan kursor ke garis untuk melihat nilainya. Ada juga "Kecepatan AI" (median dan p95 waktu jawab 15 menit terakhir, jumlah panggilan lokal/cloud, token per detik) dari waktu yang benar-benar terukur, plus status situs SENTINEL (aktif, tidak bisa diakses, SSL hampir habis) dengan ikon dan teks, tidak hanya warna. "Lihat angka" menampilkan tabelnya.
- Hemat untuk Mac lama: angka hanya diambil setiap 2 detik selama Mission Control terbuka dan jendela terlihat. Tidak ada pengambilan data di latar belakang.

## 1.0.0-rc.15 (2026-11-29, SENTINEL: pantau situs dan server)
- SENTINEL (roadmap P3): ABUD bisa memantau situs web, API, atau server/VPS milikmu lewat HTTP(S). Ketik "pantau situs tokoku.com" atau "awasi server https://api.contoh.id/health tiap 10 menit" (1–60 menit, standar 5), atau tulis di Inbox → Tambah pemantauan. Situs langsung dicek sekali dan hasilnya ditampilkan.
- Yang dicek: kode status HTTP, waktu respons, dan masa berlaku sertifikat SSL. ABUD mengabari lewat Inbox dan notifikasi kalau situs tidak bisa diakses 2× berturut-turut (supaya satu gangguan kecil tidak jadi alarm), saat situs pulih, dan sekali saat sertifikat tinggal 14 hari atau kurang. "status situs" menampilkan hasil cek terakhir semua situs.
- Hanya membaca: tidak login, tidak mengirim data, tidak mengikuti redirect, dan halaman tidak diunduh. Hanya http/https, link berisi user:password ditolak. Maksimal 20 pemantauan, dari ABUD desktop saja. Pengecekan berhenti saat Emergency Stop.

## 1.0.0-rc.14 (2026-11-29, Command Replay)
- Command Replay (roadmap P3, modul TASK FORCE): rangkaian tool yang baru saja berhasil bisa disimpan dengan nama lalu dijalankan lagi. Ketik "simpan sebagai perintah belanja" setelah ABUD berhasil, lalu "jalankan perintah belanja dengan beli roti". Kata dari permintaan asli yang muncul di argumen tool otomatis menjadi isian (maksimal 4, pisahkan dengan |). Perintah lain: "daftar perintah", "hapus perintah <nama>", "/replay <nama> <isian>".
- Replay tidak menambah wewenang: setiap langkah tetap lewat validasi tool, saklar tool di Pengaturan, level Guardian (termasuk dialog izin dan Approval Center), Shadow Run ("simulasikan: jalankan perintah …"), Emergency Stop, dan tercatat di Black Box dengan sumber "replay <nama>". Penolakan menghentikan langkah berikutnya. Replay tidak memanggil model AI, jadi cepat dan gratis.
- Batas: maksimal 8 langkah per perintah dan 30 perintah, disimpan di file data ABUD (izin 600); file yang diubah di luar ABUD dengan tool yang tidak dikenal ditolak. Hanya dari ABUD desktop, tidak dari HP.

## 1.0.0-rc.13 (2026-11-29, Uji ketahanan dan dokumentasi)
- Uji ketahanan baru `npm run test:soak` (roadmap P4): mengulang chat, izin Guardian (di jendela, ditolak, dari mode mini), mode mini dan Emergency Stop puluhan kali di Electron, mengukur memori, listener, timer dan DOM. Hasil 60 putaran di TEST_RESULTS.md: tanpa kebocoran yang terukur.
- Perbaikan: jendela utama yang disembunyikan (tutup ke tray) tidak lagi membatalkan pertanyaan yang sedang dijawab mode mini.
- Dokumentasi: Panduan Pengguna kini membahas Guardian dan Approval Center, persetujuan dari HP, Black Box, mode mini, baca tulisan di layar, audio rapat per OS, dan kesehatan skill. CROSS_PLATFORM_STATUS punya tabel fitur RC6–RC12 per OS, KNOWN_ISSUES diperbarui.

## 1.0.0-rc.12 (2026-11-29, Avatar mengikuti kejadian nyata)
- Avatar/core 3D (roadmap P4) kini bereaksi pada kejadian nyata dari aplikasi, bukan animasi karangan: saat Guardian menunggu izinmu, partikel tertarik ke tengah dan label "Menunggu izinmu" menyala; permintaan level 4 (kirim/hapus/bayar) tampil lebih kuat; saat EMERGENCY STOP aktif, core berhenti, pudar, dan berlabel "Terkunci · Emergency Stop". Urutan prioritas: terkunci > izin level 4 > izin biasa > langkah tugas. Core tidak "tidur" selama ada izin yang menunggu.

## 1.0.0-rc.11 (2026-11-29, Mode mini)
- Mode mini (roadmap P4): jendela kecil ABUD 380×232 yang selalu di atas. Bisa dibuka lewat tombol MINI di atas, menu tray/menu bar "Mode mini (selalu di atas)", atau chat "mode mini". Di macOS jendelanya turun tepat di bawah ikon menu bar; di Windows muncul di atas tray dekat jam. Kalau taskbar ada di atas atau samping, posisinya menyesuaikan.
- Di mode mini bisa bertanya ke ABUD lewat jalur chat biasa (tool, izin dan Guardian tetap sama), dan percakapannya masuk riwayat. Ada tombol Stop, EMERGENCY STOP, buka jendela penuh, dan tutup. Permintaan izin Guardian juga muncul dan bisa dijawab di mode mini.
- Batas keamanan: mode mini hanya boleh memanggil daftar perintah pendek. Pengaturan, API key, file, riwayat dan Black Box hanya bisa dibuka dari jendela penuh. Saat hanya mode mini yang terlihat, dialog konfirmasi menempel ke mode mini supaya tidak tersembunyi di macOS.
- Ringan untuk Mac lama: tanpa 3D, hanya orb CSS yang mengikuti status (diam kalau "kurangi gerakan" aktif).

## 1.0.0-rc.10 (2026-11-29, Approval Center di PC)
- Approval Center UI (roadmap P4): permintaan izin Guardian kini juga muncul sebagai kartu di pojok kanan bawah jendela ABUD, dengan nama tool, level, argumen (rahasia disamarkan) dan hitung mundur 2 menit. "Izinkan sekali" atau "Tolak" di kartu itu menutup dialog sistem dan HP; jawaban pertama yang berlaku. Kartu selalu tampil di atas HUD.
- Pengaturan → AI → Guardian menampilkan Black Box sebagai tabel: tindakan terbaru dulu, filter disetujui / ditolak / simulasi / gagal dan per level, jumlah per jenis, dan cek rantai hash. Penolakan tidak dihitung sebagai kegagalan. Hash tidak dikirim ke jendela; Black Box tidak bisa dibuka dari HP.

## 1.0.0-rc.9 (2026-11-29, Audio rapat di macOS)
- Meeting Observer di macOS (roadmap P2.3): di macOS 13 atau lebih baru, audio sistem diambil lewat ScreenCaptureKit (loopback audio Electron), dengan dialog izin yang sama seperti di Windows. Belum diuji di Mac sungguhan; masuk daftar tes akhir.
- macOS 12 (termasuk MacBook Air 2015) tidak punya API audio sistem. ABUD sekarang menjelaskannya dan menyarankan mikrofon atau driver gratis BlackHole, bukan gagal diam-diam.
- Tabel kemampuan membaca versi macOS sungguhan (dari versi kernel Darwin).

## 1.0.0-rc.8 (2026-11-29, OCR layar di perangkat)
- Vision lanjutan (roadmap P2.1): tool baru `read_screen_text` membaca TEKS di layar dengan OCR bawaan OS, di perangkat: Windows.Media.Ocr di Windows, Vision di macOS (10.15+, jadi jalan di MacBook Air 2015 dengan macOS 12). Tidak butuh Ollama atau AI vision.
- Masking: password, PIN, OTP/kode verifikasi, nomor kartu (cek Luhn), NIK 16 digit, nomor rekening, API key/token/JWT, email, dan nomor telepon disamarkan sebelum teks dipakai model mana pun. Agen cloud boleh memakai tool ini karena yang dikirim hanya teks yang sudah disamarkan; screenshot tidak pernah dikirim.
- Kalau `inspect_screen` gagal karena tidak ada AI vision lokal, ABUD diarahkan memakai `read_screen_text`.
- CI baru `ocr.yml`: OCR dijalankan di Windows, Mac Intel dan Mac Apple Silicon sungguhan pada gambar uji.

## 1.0.0-rc.7 (2026-11-29, Skills manifest v2)
- Skills manifest v2 (roadmap P2.5): SKILL.md boleh menyebut `os`, `arch`, `version` dan `min-abud`. Pengaturan → Skill Library menampilkan kesehatan tiap skill di perangkat ini (siap / tidak didukung + alasan / diblokir Guardian); `/skill` menolak skill yang tidak cocok dengan OS, prosesor atau versi ABUD. Paket skill membawa manifest.
- Resep bawaan melaporkan kesehatannya per OS (dukungan OS, pengaturan yang perlu dinyalakan, izin macOS). Resep yang tidak bisa jalan di OS ini (misalnya kontrol jendela di macOS) tidak lagi ditawarkan ke AI.

## 1.0.0-rc.6 (2026-11-29, Persetujuan dari HP)
- Guardian dari HP (roadmap P2.4): kalau ABUD butuh persetujuan untuk suatu tindakan, HP tepercaya dengan izin "Kontrol PC terbatas" melihatnya di Menu → Persetujuan Guardian dan bisa menjawab "Izinkan sekali" atau "Tolak". Jawaban pertama (PC atau HP) yang berlaku; dialog di PC menutup sendiri. Tanpa jawaban 2 menit = ditolak. Tindakan level 4 (kirim/hapus/bayar) hanya bisa disetujui di PC; HP hanya bisa menolak. Argumen yang mirip rahasia disamarkan di HP. Black Box mencatat siapa yang menjawab.
- Permintaan dari HP yang butuh persetujuan kini menunggu jawaban (dari HP atau PC), tidak langsung ditolak.
- Tes Electron untuk HP (`test:phone`, `test:connect`) diperbarui ke tata letak HP terbaru.

## 1.0.0-rc.5 (2026-11-29, P0 + roadmap P2)
- Riset mendalam (P2.2): laporan riset dan riset web kini menandai temuan dari sumber berbeda yang mungkin bertentangan (angka berbeda dengan satuan sama, atau satu sumber menyangkal yang lain). ABUD tidak memutuskan mana yang benar.
- Dokumen profesional (P2.6): dokumen buatan ABUD diverifikasi sebelum dilaporkan selesai (ada, tidak kosong, tanda format DOCX/PPTX/XLSX/PDF benar); kalau tidak valid, ABUD melapor gagal.

## 1.0.0-rc.4 (2026-11-29, Agen cloud)
- Perbaikan Mac tanpa AI lokal: permintaan tindakan ("bukain Spotify", "simpenin di notes", "ingetin jam 7") sekarang langsung DIJALANKAN oleh model cloud (9Router, lalu Groq) lewat tool ABUD asli, bukan dijawab "ucapkan perintah ini". Izin Settings, validasi argumen, dan konfirmasi desktop sama persis dengan jalur Ollama.
- Hanya tool yang relevan dikirim (maks 12); `inspect_screen` dan memori lintas sesi tidak pernah dikirim; hasil tool dipotong 3.500 karakter dan disaring dari kredensial.
- Tool baru: `open_installed_app` (aplikasi terinstal; aplikasi umum seperti Spotify/Chrome/Word tanpa akses penuh, lainnya perlu akses penuh) dan `open_file`. `open_app` dan `open_chrome` kini jalan di macOS (TextEdit/Calculator, Chrome atau browser bawaan).
- Pengaturan → AI: "Agen cloud" (default aktif).
- Workspace proyek + Memory Core (roadmap P1.3/P1.4): "mulai proyek <nama>", "keputusan: …", "langkah berikutnya: …", "checkpoint", "selesai: …", "daftar proyek", "cari di proyek …", "tutup proyek", dan "lanjutkan proyek yang kemarin" (ringkasan: checkpoint, keputusan, langkah terbuka, permintaan terakhir). Disimpan lokal di SQLite FTS5 (`abud-core.db`, bawaan Electron), cadangan JSON bila SQLite tidak tersedia. Proyek aktif diberikan sebagai konteks singkat ke AI.
- GUARDIAN (roadmap P2.0): setiap tool AI punya level akses 0–4 (baca saja, buat lokal, buka & web, aksi di aplikasi lain, kirim/hapus/bayar). Pengaturan → AI → Guardian menentukan sampai level berapa ABUD boleh bertindak tanpa bertanya (default 3 = perilaku lama); level 4 selalu bertanya. Black Box: log tindakan berantai SHA-256 (`blackbox.jsonl`), ketik "black box" untuk melihat dan memeriksa keutuhannya. Shadow Run: "simulasikan: <permintaan>" menjalankan hanya tool baca-saja dan mensimulasikan sisanya.
- Task Engine (roadmap P1.5): permintaan bertahap ("bukain Spotify lalu catat playlist") mendapat panduan rencana → jalankan → periksa → pulihkan → laporan; tool yang gagal membawa petunjuk alternatif (misalnya Spotify tidak terinstal → versi web), dan jawaban diakhiri ringkasan langkah ✓/✗ bila ada beberapa langkah atau kegagalan.
- CORTEX (langkah pertama P1.1): "kenapa tadi pakai cloud?" / "jejak keputusan" menjelaskan jalur giliran sebelumnya dari log nyata ABUD (pemahaman maksud, agen cloud, model, kedalaman, Guardian), bukan tebakan model.

## Unreleased (2026-11-29, ABUD Server)
- ABUD Server opsional (`server/`, Python): API FastAPI kompatibel OpenAI dengan token, memori vektor PostgreSQL + pgvector, cache Redis, inferensi vLLM → transformers → 9Router dengan perpindahan otomatis, RAG lewat LangChain core, dan model hub (katalog sesuai RTX 3060 Ti 8 GB, unduh safetensors saja). Docker Compose dengan profil `gpu` untuk vLLM. Panduan: `server/README.md`, arsitektur: `docs/final/ABUD_SERVER.md`.
- Settings → AI: "ABUD Server" (default mati). Kalau aktif, ingatan lintas percakapan memakai embedding dari server; server mati → kembali ke pencarian kata kunci. Server juga bisa dipakai sebagai otak chat lewat kolom 9Router (`<server>/v1`, model `abud-local`).

## Unreleased (2026-11-28, Principal Directive)
- Mission Control (F16): satu layar berisi yang perlu perhatian (kritis, peringatan, info), tugas, rumah, HP, dan pemakaian. Hanya baca; tetap tampil saat Emergency Stop aktif.
- Laporan pemakaian (F25): token per provider/model, waktu respons, sisa kuota Groq bila diketahui, dan tips dari data nyata; biaya selalu Rp0. Di Pengaturan → AI & Model atau "berapa pemakaian token hari ini".
- Pencarian file lokal (F12): indeks dari folder yang diizinkan, melewati file tersembunyi, symlink, file mirip rahasia, dan folder dependensi. "cariin file soal kontrak sewa", "presentasi bulan lalu".
- Studio dokumen (F11): semua dokumen buatan ABUD dengan pratinjau, edit, dan versi; simpan selalu membuat file baru, juga ke format lain.
- Galeri skill (F24): 8 skill teks bahasa Indonesia dipasang sekali klik lewat Skill Guardian; ekspor/impor paket skill JSON.
- Handoff HP↔PC (F19): "Lanjutkan di HP" / "Lanjutkan di PC" membuka percakapan yang sama di perangkat lain; tidak ada yang berjalan otomatis.
- Bila tidak ada Groq maupun Ollama, pesan error kini memberi petunjuk mengisi Groq API key.
- Suite evaluasi (D3-15): `npm run eval` menguji pemahaman perintah informal, hitungan, ketahanan injeksi, dan kejujuran klaim dengan kalimat baru. Run pertama 38/49 menemukan celah nyata (kata "kabarin/ingetin/kasih tau", "perangkat apa aja yang lagi nyala", "dijual 100rb", "50 juta jadi 100 juta", instruksi tersembunyi di komentar HTML); semua diperbaiki, kini 50/50. Laporan di `docs/final/EVALUATION_REPORT.md`.
- Panduan pengguna dan panduan admin berbahasa Indonesia: `docs/final/USER_GUIDE.md`, `docs/final/ADMIN_GUIDE.md`.
- Tarif listrik (Rp/kWh) di Pengaturan → Personalisasi; ABUD Home menampilkan perkiraan biaya energi. Batas harian panggilan Groq, setelahnya beralih ke Ollama.
- Template profesional (F14): `/template` menampilkan 10 template kerja bawaan; `/template pakai <id>; field=isi` mengisi tanpa AI (field kosong ditandai), `/template simpan …` membuat file docx/xlsx/pptx/md, `/template impor|ekspor` untuk paket JSON.
- Belajar dari demonstrasi (F09): "mulai rekam", beri perintah rumah satu per satu, lalu "simpan sebagai <nama>"; ABUD menyimpan langkah yang berhasil sebagai scene yang dijalankan dengan namanya. Membuka kunci tidak pernah direkam. Kelola di tab Home.
- Kotak masuk terpadu (F15) dan pemantau event (F18): tab Kotak masuk berisi pengingat, hasil tugas, rutinitas rumah, aksi dari HP, temuan pemantau, dan Gmail belum dibaca. Pemantau dibuat dari kalimat biasa (folder, pintu/kunci, daya, RAM, tugas gagal) dan hanya memberi tahu. Lihat `docs/final/INBOX_AND_MONITORING.md`.
- Kedalaman berpikir adaptif (F01): cepat/seimbang/mendalam per permintaan mengatur reasoning effort dan token Groq, anggaran model lokal, dan mode /think Qwen3; isyarat seperti "jawab singkat" atau "pikirkan matang-matang" dihormati.
- Koreksi diri (F02): jawaban diperiksa lokal untuk hitungan salah, klaim tindakan tanpa tindakan, tautan tanpa sumber, dan bahasa; temuan tampil sebagai catatan Koreksi ABUD. Dewan ahli (F04): `/council` dengan tiga ahli independen, suara dihitung kode, dan moderator. Lihat `docs/final/SELF_CORRECTION_AND_COUNCIL.md`.
- ABUD Connect kontrol PC terbatas: izin baru per perangkat untuk kunci layar, volume/media, dan Emergency Stop dari HP (dua ketukan). Perintah tetap tanpa shell, satu aksi per detik, notifikasi di PC. Lanjut hanya dari PC.
- ABUD Connect sinkron: HP tepercaya bisa melihat tugas, pengingat dan percakapan dari PC (sesuai izin), menjeda/melanjutkan/membatalkan tugas, dan menambah pengingat. Salinan tersimpan di HP; tulisan saat PC tidak terjangkau diantrekan dan dikirim tepat sekali. Versi, SHA-256, tombstone, dan cek konflik versi.
- ABUD Home energi: daya dan energi dari sensor Home Assistant tampil di tab Home dan bisa ditanya lewat chat ("berapa pemakaian listrik sekarang"); perangkat tanpa sensor tidak ditebak.
- ABUD Home PIN pemilik: aksi berisiko tinggi (buka kunci) hanya berjalan setelah PIN 6–12 angka diketik di PC (hash scrypt terenkripsi, terkunci 5 menit setelah 5 kali salah). Klik biasa, suara saja, HP, scene, dan rutinitas tidak pernah cukup.
- ABUD Home rutinitas: "setiap hari jam 18.00 nyalain lampu teras" menjadi rutinitas lokal setelah pratinjau dan konfirmasi pemilik; dikelola di tab Home; tidak pernah aksi berisiko tinggi dan tidak mengejar jadwal terlewat. Pemicu kondisi ditolak dengan penjelasan.
- ABUD Home: izin rumah mengikuti izin perangkat tepercaya (HP di LAN = lokal, lewat VPN = jarak jauh); HP dengan kode sesi hanya aksi risiko rendah. Aturan rumah di dashboard (Local Only, rentang suhu AC, volume maksimum) dan nama lain perangkat.
- Remote Connect opsi A: perangkat tepercaya lewat VPN pribadi (Tailscale/WireGuard), mati secara bawaan, hanya request bertanda tangan. Desain dan opsi relay di `docs/final/REMOTE_CONNECT_DESIGN.md`.
- ABUD Connect: perangkat tepercaya dengan pairing QR, kunci WebCrypto P-256 non-extractable di HP, request bertanda tangan (anti-replay), izin per perangkat, tangguhkan/cabut/hapus di PC. Lihat `docs/final/CONNECT.md`.
- Perbaikan `test:phone` (label tombol dan fixture model lokal) dan `test:connect` baru.
- Master Requirements Registry (3.475 butir dari lima direktif), matriks keterlacakan, matriks 26 fitur, registri otorisasi, roadmap, blocker, laporan tes baseline di `docs/requirements/`.
### Ditambahkan
- Suara full-duplex: state machine suara, gate barge-in anti-gema berbasis level output, satu listener interupsi per giliran, prefetch TTS, potongan pertama pendek.
- Maksud interupsi Indonesia/Inggris: stop, jeda, lanjut, ulang bagian terakhir, batalkan tugas, instruksi baru.
- Latensi barge-in (p50/p95) tampil di panel VOICE STATUS.
### Diperbaiki
- Smoke hands-free (`test:handsfree`) yang sudah gagal sejak default privasi lokal; kini lulus termasuk mode barge-in.

## 1.0.0 (build final, 2026-11-28)
### Ditambahkan
- Unified Context Intelligence: Context Hub per percakapan, resolver referensi, planner follow-up Indonesia informal ("bacain yang pertama", "ringkas dong", "simpan ke docs").
- Universal Agent Orchestrator (ledger state, verifikasi, loop guard, kompresi) — diadaptasi dari OpenJarvis (Apache-2.0).
- Adaptive model router (Ollama + Groq free, privasi dijaga).
- Injection scanner Indonesia/Inggris.
- 3D Intelligence Core + avatar holografik maskulin, Agent Center, kategori pengaturan Tampilan, mode diagnostik.
- Benchmark konteks deterministik (`npm run bench:context`).
- CI Windows & macOS (x64 + arm64 native), entitlements macOS.
### Diperbaiki
- Error Ollama tidak lagi menimpa laporan email/workspace.
- Pesan kegagalan spesifik, bukan selalu "Ollama belum siap".
- macOS: mikrofon ditolak di hardened runtime (entitlement ditambahkan).
- macOS: `say` memakai voice Indonesia.
- Output Google dalam bahasa alami, JSON mentah hanya di mode diagnostik.
- Font diblokir CSP.
### Diubah
- Redesign total UI black-crimson; nama installer sesuai direktif.
