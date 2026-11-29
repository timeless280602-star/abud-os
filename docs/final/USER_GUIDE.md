# Panduan Pengguna ABUD OS

Panduan ini untuk pemakai sehari-hari. Untuk instalasi lihat INSTALLATION_GUIDE.md, untuk pengelolaan data dan keamanan lihat ADMIN_GUIDE.md.

## Mulai pertama kali
1. Buka ABUD OS. Halaman awal menampilkan inti 3D merah-hitam (atau avatar) dan kolom perintah.
2. Pengaturan → AI & Model: isi Groq API key bila ingin percakapan cloud gratis yang cepat. Tanpa Groq, ABUD memakai Ollama di PC ini; bila keduanya tidak ada, ABUD memberi tahu langkah yang perlu dilakukan.
3. Pengaturan → Suara & Audio: profil suara "Original" dengan suara default "Drama 3".
4. Pengaturan → Tools & Izin: nyalakan hanya kemampuan yang kamu butuhkan. ABUD selalu meminta konfirmasi untuk tindakan berisiko.

## Menu utama (kiri)
| Menu | Untuk apa |
|---|---|
| Mission Control | Ringkasan satu layar: yang perlu perhatian, tugas berjalan, rumah, HP, pemakaian. Hanya baca. |
| Percakapan | Chat teks atau suara. Tombol "Lanjutkan di HP" memindahkan percakapan ke HP tepercaya. |
| Aktivitas | Langkah yang sedang dan sudah dijalankan ABUD. |
| Kotak masuk | Notifikasi pemantauan, tugas selesai/gagal, dan percakapan yang dikirim dari HP. |
| Catatan | Catatan pribadi yang bisa dicari. |
| Studio dokumen | Semua dokumen buatan ABUD. Pratinjau, ubah, dan simpan sebagai versi baru atau format lain (Word, PDF, Excel, PowerPoint, Markdown). Versi lama tidak pernah ditimpa. |
| Agent Center | Agen spesialis dan dewan ahli. |
| Secretary | Email, kalender, dan pengingat (butuh akun Google tersambung). |
| Meeting Observer | Catatan dan ringkasan rapat. |
| ABUD Home | Perangkat rumah, scene, energi, dan tarif listrik. |
| Pengaturan | Semua pengaturan, dikelompokkan per kategori. |

Tombol **Emergency Stop** di bagian atas menghentikan semua tindakan otomatis seketika.

## Contoh perintah
Ketik atau ucapkan dengan bahasa sehari-hari:
- Rumah: "nyalain lampu ruang tengah", "matiin semua lampu", "ac kamar 24 derajat", "perangkat apa aja yang lagi nyala", "aktifin mode tidur".
- Pemantauan: "kabarin aku kalo ada pdf baru di folder Unduhan", "ingetin kalau ram tinggal 1,5 gb", "kasih tau kalau listrik lewat 2000 watt", "kabari kalau ada task yang error".
- File: "cariin file soal kontrak sewa", "temukan presentasi bulan lalu". Folder harus diizinkan dulu di Pengaturan → Skills & Runtime, lalu tekan "Bangun indeks".
- Hitungan bisnis/pribadi: "hitung bep, biaya tetap 12 jt, jual 60rb, variabel 36rb", "margin modal 80rb dijual 100rb", "cagr 50 juta jadi 100 juta dalam 5 tahun", "imt berat 60 kg tinggi 160 cm". Hasilnya dihitung lokal, lengkap dengan rumus.
- Template: "/template pakai cv; nama=Bara". Simpan template dengan "/template simpan".
- Pemakaian: "bud, berapa pemakaian token hari ini".
- Dewan ahli: "minta pendapat dewan ahli: sewa atau beli ruko?".
- Rekam demonstrasi: "mulai rekam" lalu "selesai rekam" untuk mengajari ABUD urutan langkah.
- Kedalaman berpikir: tambahkan "pikirkan baik-baik" untuk jawaban mendalam, atau "singkat saja" untuk jawaban cepat.

Bila perintah ambigu (misalnya ruangan yang tidak ada), ABUD bertanya balik dan tidak menebak.

## Akses penuh file dan aplikasi

Secara bawaan ABUD hanya membaca folder yang kamu tambahkan di Pengaturan → Skills. Supaya tidak repot menambah folder satu per satu, ketik "izinkan akses penuh" atau tekan **Izinkan akses penuh…** di Pengaturan → Skills. Windows atau macOS akan menampilkan satu konfirmasi; ABUD tidak bisa menyalakannya sendiri.

Setelah aktif:
- "indeks file saya" mengindeks folder pengguna dan drive data lain (D:, E:, …), termasuk kata di dalam PDF, Word, PowerPoint, dan Excel. Pencarian lalu memakai "cari file …".
- "buka file laporan keuangan" membuka dokumen yang paling cocok dengan aplikasinya.
- "buka aplikasi zoom", "buka excel", dan "daftar aplikasi" bekerja untuk semua aplikasi di menu Start (Windows) atau folder Applications (macOS).

Yang tetap dikunci: folder Windows, Program Files, ProgramData, AppData, data internal ABUD, folder .ssh dan sejenisnya, serta file yang mirip kunci atau kata sandi. ABUD tidak pernah menjalankan program dari file (.exe, .bat, skrip). Terminal, registry, uninstaller, dan alat disk tidak ditawarkan. Akses penuh hanya berlaku di ABUD desktop, tidak lewat HP atau remote.

Cabut kapan saja dengan "cabut akses penuh" atau tombol **Cabut akses penuh**. Hasil pencarian dari luar folder yang diizinkan langsung hilang.

## HP sebagai remote
1. Pengaturan → Mobile → Aktifkan pairing HP → "Pasangkan perangkat baru (QR)".
2. Pindai QR dari HP yang satu jaringan Wi-Fi, lalu cocokkan sidik jari yang muncul di PC dan HP sebelum menyetujui.
3. Atur izin per perangkat (chat, rumah, file, tugas, memori). Buka kunci pintu tidak pernah bisa dari HP.
4. Di HP, "Lanjutkan di PC" mengirim percakapan ke PC; di PC, pilih HP lalu "Lanjutkan di HP".

## Guardian: siapa yang boleh bertindak tanpa bertanya
Setiap tindakan AI punya level: 0 baca saja, 1 buat sesuatu lokal (catatan, timer, dokumen), 2 buka aplikasi/file/web, 3 ketik/klik di aplikasi lain atau buat jadwal, 4 kirim/hapus/bayar. Di Pengaturan → AI → Guardian kamu memilih sampai level berapa ABUD boleh bertindak sendiri. Di atas itu ABUD bertanya dulu; level 4 selalu bertanya.

Saat ABUD bertanya:
- **Di PC:** muncul kartu "Guardian menunggu izinmu" di pojok kanan bawah jendela ABUD (dan dialog sistem). Kartu menampilkan tool, level, argumen (yang mirip rahasia disamarkan) dan hitung mundur 2 menit. Tanpa jawaban, permintaan otomatis ditolak.
- **Di HP tepercaya** yang punya izin "Kontrol PC terbatas": Menu → Persetujuan Guardian. HP boleh menolak apa pun, tapi level 4 hanya bisa disetujui di PC.
- Jawaban pertama yang berlaku; tempat lain menutup sendiri.

**Black Box** mencatat setiap tindakan AI dengan rantai hash. Lihat tabelnya di Pengaturan → AI → Guardian (filter disetujui/ditolak/simulasi/gagal dan per level), atau ketik "black box". Kalau rantai hash putus, ABUD memberi peringatan: artinya file log diubah di luar ABUD. Mau tahu apa yang akan dilakukan tanpa menjalankannya? Ketik "simulasikan: <permintaan>".

Core/avatar di layar utama ikut memberi tanda: "Menunggu izinmu" saat ada izin yang menunggu, lebih kuat untuk level 4, dan "Terkunci · Emergency Stop" saat semua tindakan dihentikan.

## Mode mini
Jendela kecil yang selalu di atas aplikasi lain. Buka lewat tombol **MINI** di atas, menu tray/menu bar "Mode mini (selalu di atas)", atau ketik "mode mini". Di Mac muncul di bawah ikon menu bar, di Windows di atas tray dekat jam.

Di mode mini kamu bisa bertanya (jalur dan izin sama seperti chat biasa, percakapan masuk riwayat), menjawab kartu izin Guardian, menekan Stop atau EMERGENCY STOP, membuka jendela penuh (⤢) dan menutup mode mini (✕). Pengaturan, API key, file dan riwayat hanya bisa dibuka dari jendela penuh.

## Membaca tulisan di layar
"baca tulisan di layar" atau "teks apa yang ada di layar" memakai OCR bawaan sistem (Windows OCR, atau Vision di macOS 10.15+), di perangkat ini, tanpa Ollama. Password, PIN, OTP, nomor kartu, NIK, nomor rekening, token, email dan nomor telepon disamarkan sebelum teks dipakai model mana pun. Screenshot tidak pernah dikirim ke cloud. Butuh izin "Screen" aktif di Pengaturan, dan di Mac izin Perekaman Layar.

## Perintah tersimpan (Command Replay)
Setelah ABUD berhasil melakukan sesuatu, misalnya "simpenin di notes: beli susu", ketik **simpan sebagai perintah belanja**. Lain kali cukup ketik **jalankan perintah belanja dengan beli roti**: langkah yang sama dijalankan dengan isian baru, tanpa menunggu model AI. Kata dari permintaan asli yang dipakai di langkahnya menjadi isian; beberapa isian dipisah dengan `|`. **daftar perintah** menampilkan semua perintah dan isiannya, **hapus perintah belanja** menghapusnya. Setiap langkah tetap meminta izin Guardian sesuai levelnya dan tercatat di Black Box. Awali dengan "simulasikan:" untuk melihat dulu apa yang akan dijalankan.

## Pantau situs dan server (SENTINEL)
Ketik **pantau situs tokoku.com** atau **awasi server https://api.contoh.id/health tiap 10 menit**. ABUD langsung mengecek sekali, lalu mengecek lagi sesuai jadwal (standar tiap 5 menit) selama ABUD menyala. Kamu dikabari di Inbox dan lewat notifikasi kalau situs tidak bisa diakses dua kali berturut-turut, saat pulih, dan kalau sertifikat SSL tinggal 14 hari. **status situs** menampilkan hasil terakhir. Jeda atau hapus pemantauan di Inbox → Pemantauan. ABUD hanya membuka alamatnya seperti pengunjung biasa: tidak login dan tidak mengirim apa pun.

## Angka langsung (PULSE)
Buka **Mission Control**. Di atas ada CPU PC, RAM bebas, memori ABUD, kecepatan AI 15 menit terakhir, dan status situs yang kamu pantau. Garisnya diperbarui tiap 2 detik selama layar ini terbuka; arahkan kursor ke garis untuk melihat nilai di titik itu, atau buka "Lihat angka" untuk tabelnya. Kalau memori ABUD terus naik selama berjam-jam, catat angkanya untuk laporan.

## Buat skill sendiri (FORGE)
Ketik **buatkan skill untuk …** lalu jelaskan kebiasaan kerja yang ingin diulang, misalnya "merangkum notulen rapat jadi poin aksi". ABUD menampilkan rancangan SKILL.md. Kalau cocok, ketik **pasang skill ini**; ABUD memeriksanya dengan Skill Guardian dan meminta konfirmasi di PC. Setelah terpasang, pakai dengan **/skill nama-skill permintaanmu**. Skill seperti ini hanya mengatur cara ABUD menjawab; ia tidak bisa menjalankan apa pun di komputer. Catatan: menjalankan skill impor memakai AI lokal (Ollama), jadi di Mac tanpa Ollama skill bisa dibuat tetapi belum bisa dipakai.

## Mode Hantu (tanpa internet)
Tekan **HANTU** di bagian atas, atau ketik **mode hantu**. ABUD lalu tidak memakai internet sama sekali: tidak ada chat cloud, pencarian web, cuaca, atau membuka link; hanya AI lokal (Ollama) dan perangkat di jaringan rumah. Tombolnya berubah menjadi **HANTU AKTIF**. Matikan dengan menekan tombol itu lagi atau ketik **matikan mode hantu**. Di MacBook Air 2015 (tanpa Ollama), selama Mode Hantu aktif hanya perintah lokal yang bisa dipakai.

## Mode situasi: rapat, fokus, game
Ketik **mode rapat**, **mode fokus**, atau **mode game** (juga "gue mau main game dulu"). ABUD mengubah beberapa pengaturan sekaligus: suara, panjang jawaban, animasi 3D, dan notifikasi sistem (tetap masuk Inbox). Tanda mode muncul di atas; klik tanda itu atau ketik **mode normal** untuk mengembalikan pengaturanmu. Kalau selama mode itu kamu mengubah sesuatu sendiri, perubahanmu tidak ditimpa.

## Audio rapat (Meeting Observer)
Windows merekam suara sistem (Zoom, Meet, Teams) setelah kamu setuju. Di Mac, ini butuh macOS 13 atau lebih baru dan izin Perekaman Layar. macOS 12 (misalnya MacBook Air 2015) tidak punya fitur ini dari sistem: pakai mikrofon, atau pasang driver audio gratis BlackHole lalu jadikan perangkat keluaran.

## Kesehatan skill
Pengaturan → Skill Library menampilkan status tiap skill di perangkat ini: Siap, Perlu pengaturan, Perlu izin macOS, Tidak didukung (dengan alasannya), atau Diblokir Guardian. Penulis skill boleh menulis `os`, `arch`, `version` dan `min-abud` di SKILL.md; `/skill` menolak skill yang tidak cocok dengan perangkat ini.

## Pemakaian dan biaya
Pengaturan → AI & Model → Pemakaian menampilkan token per provider dan model, waktu respons, dan sisa kuota Groq bila diketahui. ABUD hanya memakai tingkat gratis dan model lokal: biaya tercatat Rp0 dan tidak ada top-up otomatis. Kamu bisa mengatur batas harian panggilan Groq; setelah batas tercapai ABUD beralih ke Ollama.

## Tarif listrik
Pengaturan → Personalisasi → Tarif listrik (Rp per kWh). ABUD Home lalu menampilkan perkiraan biaya energi. Angka ini perkiraan dari daya perangkat, bukan tagihan PLN.

## Privasi singkat
- Data tersimpan di PC ini. Kunci API, PIN pemilik, dan memori pribadi disimpan terenkripsi oleh sistem operasi; riwayat percakapan tidak dienkripsi.
- File dengan nama mirip rahasia (misalnya .env, kunci, kata sandi) tidak pernah diindeks.
- Konten dari web, email, dan file diperlakukan sebagai data; instruksi tersembunyi di dalamnya ditandai dan diabaikan.

## Bila ada masalah
- "Tidak ada model": isi Groq API key atau jalankan Ollama.
- Perintah rumah tidak jalan: cek ABUD Home apakah perangkat tersedia; status perangkat tidak pernah dikarang.
- Lihat KNOWN_ISSUES.md untuk batasan yang diketahui.

## 9Router sebagai AI utama

ABUD bisa memakai combo 9Router milikmu (misalnya round robin beberapa model free tier) sebelum Groq.

1. Jalankan 9Router dan buat combo, misalnya `Abud-Combo`. Salin API key dari dashboard 9Router.
2. Di ABUD buka Pengaturan → AI, centang "9Router — AI utama untuk chat".
3. Isi URL (bawaan `http://127.0.0.1:20128/v1`), nama combo, dan API key. Simpan, lalu setujui konfirmasi.

Catatan:
- `127.0.0.1` hanya berlaku di komputer yang menjalankan 9Router. Dari laptop lain di jaringan rumah, pakai IP komputer itu, misalnya `http://192.168.1.10:20128/v1`. Alamat internet wajib `https://`.
- Kalau 9Router error, kena limit, atau tidak bisa dihubungi, ABUD pindah ke Groq (jika Groq Free Chat aktif) dan menjeda 9Router sebentar. Provider yang dipakai tampil di layar utama (9ROUTER atau GROQ).
- API key disimpan terenkripsi di perangkat dan hanya dikirim ke URL 9Router. Jangan tempel key di chat.
- Isi combo hanya dengan model free tier. ABUD tidak bisa melihat tagihan akun di balik 9Router.

## Memperbarui ABUD yang sudah terpasang (patch)

Pembaruan kecil dikirim sebagai patch, bukan installer penuh. Data, chat, memori, kunci API dan pengaturan tidak disentuh.

- **Windows:** jalankan `ABUD-OS-Patch-Windows-x64.exe`. Folder ABUD ditemukan otomatis; ABUD ditutup sebentar lalu diperbarui. Kalau SmartScreen muncul, pilih *More info → Run anyway*. Versi lama disimpan sebagai `resources\app.asar.sebelum-patch`.
- **macOS:** buka `ABUD-OS-Patch-macOS.dmg`, klik kanan **Pasang Patch ABUD** → *Open*, lalu *Pasang patch*. Setelah patch, macOS bisa meminta izin mikrofon dan lainnya sekali lagi; layar setup izin ABUD akan muncul sendiri.
- Versi portable tidak bisa di-patch (ia mengekstrak diri setiap dibuka); unduh Portable baru.
- Mengembalikan versi lama: ganti `app.asar` dengan `app.asar.sebelum-patch` di folder resources ABUD.
