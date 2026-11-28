# ABUD OS v0.5.0 — Skill & aplikasi lokal

Patch source kumulatif untuk source resmi v0.2.0, v0.3.0, atau v0.4.0. Tidak perlu memasang patch lama satu-satu. Bukan aplikasi/EXE lengkap. Tidak membawa model AI atau installer aplikasi pendukung.

## 1. Pasang patch

1. Tutup ABUD, termasuk ikon tray. Jangan biarkan `npm start` berjalan.
2. Ekstrak ZIP ke `D:\ABUD-Update`. Pastikan file ini benar-benar ada:
   `D:\ABUD-Update\ABUD_OS_Patch_v0.5.0\APPLY_PATCH.ps1`.
3. Buka PowerShell biasa. Tidak perlu Run as administrator.
4. Periksa lokasi dan jalankan:

```powershell
Test-Path "D:\ABUD-Update\ABUD_OS_Patch_v0.5.0\APPLY_PATCH.ps1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\ABUD-Update\ABUD_OS_Patch_v0.5.0\APPLY_PATCH.ps1" -ProjectPath "D:\ABUD-Update\abud-os"
```

`Test-Path` harus `True`. Jika `False`, buka folder hasil ekstrak: mungkin ada folder ganda. Salin lokasi file yang benar; jangan terus mengulangi lokasi yang tidak ada.

Installer memeriksa hash seluruh file sebelum perubahan, membuat backup, dan menolak source yang sudah diedit di luar versi resmi. Jangan paksa overwrite saat ada konflik. Simpan pesan error dan source terbaru untuk disesuaikan.

5. Setelah muncul `Patch v0.5.0 terpasang`, jalankan satu per satu. Lanjut hanya bila perintah sebelumnya sukses:

```powershell
Set-Location "D:\ABUD-Update\abud-os"
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd start
```

`npm test` menguji adapter MCP tanpa API berbayar. Tes dokumen otomatis dilewati jika Python/MarkItDown belum tersedia di komputer. Semua tes utama harus berhasil. Test symlink dilewati di Windows karena dapat memerlukan hak tambahan.

6. API key, voice ID, model Fish Audio, percakapan, dan catatan di AppData tidak diganti installer. Pengaturan lama tetap dipertahankan; kolom baru mendapat nilai awal. Jangan mengganti model Fish yang sudah cocok hanya untuk memasang patch ini.

## 2. Pasang runtime kelima skill

Tutup ABUD lagi. Node.js 20+ dan Google Chrome diperlukan. Dari source ABUD:

```powershell
Set-Location "D:\ABUD-Update\abud-os"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\SETUP_SKILLS.ps1"
```

Ini mengunduh paket Playwright MCP, filesystem MCP, dan memory MCP dengan npm lockfile. Runtime default berada di `%APPDATA%\ABUD OS\skill-runtime`. Bisa diulang bila unduhan gagal. Jangan jalankan saat ABUD menggunakan skill.

Untuk dokumen + wake word, pasang **Python 3.11 64-bit** dari https://www.python.org/downloads/windows/ beserta Python Launcher (`py`). Buka PowerShell baru, cek `py -3.11 --version`, lalu:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\SETUP_SKILLS.ps1" -Documents -WakeWord
```

Unduhan model wake membutuhkan internet. Python dibuat dalam venv terpisah. Paket utama dipin versinya; dependensi turunan Python diselesaikan pip saat pemasangan. Model dan runtime tidak dimasukkan ke ZIP supaya ringan.

Jika hanya perlu dokumen: pakai `-Documents`. Jika hanya wake word: pakai `-WakeWord`. Jalur runtime kustom didukung melalui `-RuntimePath`; samakan dengan kolom runtime di ABUD.

## 3. Aktifkan di ABUD

1. Jalankan `npm.cmd start` dari folder source.
2. Buka **Pengaturan → Skill & Model Lokal**.
3. Tambahkan folder kerja khusus, misalnya `D:\ABUD-Documents`, melalui **Tambah folder baca/tulis skill**. Ini memberi akses baca/tulis hanya ke folder tersebut. Pilih folder yang memang boleh diedit ABUD; jangan pilih seluruh drive atau folder akun Windows.
4. Klik **Simpan pengaturan**. Tes browser, files, dan memory satu per satu. Tulisan “file ditemukan” hanya deteksi instalasi; tombol tes benar-benar menyambung ke server.
5. Hasil dokumen/gambar/transkrip ada di **Buka folder hasil ABUD**. Setiap pekerjaan memakai folder baru agar hasil lama tidak tertimpa.
6. Biarkan **Aktifkan aksi/tool** menyala. Model chat perlu mendukung tool calling.

### Playwright / Chrome

Contoh: “Buka YouTube lewat skill browser, cari Bara Satu mimpi roleplay, lalu jelasin tiga hasil teratas yang terlihat.”

ABUD bisa membaca struktur halaman, mengeklik, mengisi pencarian, dan berpindah tab. Browser skill memakai **profil Chrome khusus ABUD**, bukan tab pribadi yang sedang terbuka. Login, CAPTCHA, dan izin situs mungkin tetap perlu dilakukan sendiri di jendela tersebut. Kontrol Windows dan penjelasan layar PC dari v0.4 tetap tersedia.

Contoh pendek “cari ... di YouTube” bisa memakai jalur pencarian langsung v0.4. Untuk rangkaian klik lanjutan, sebut “lewat skill browser”. ABUD tidak mengaku selesai sebelum menerima hasil tool. Gunakan Stop untuk membatalkan; periksa halaman bila sudah terjadi tindakan parsial sebelum mengulangi.

### Dokumen / MarkItDown

- “Baca dan ringkas file D:\ABUD-Documents\rapat.docx.”
- “Bikin Word berjudul Agenda Komunitas untuk rapat Jumat, simpan hasilnya.”
- “Buat Excel pengeluaran dengan kolom tanggal, kebutuhan, jumlah.”
- “Buat presentasi 5 slide tentang rencana komunitas.”

Baca PDF, DOCX, PPTX, XLSX/XLS, TXT, MD, CSV, HTML, JSON; maksimum input 40 MB dan teks ekstraksi 30.000 karakter per panggilan. PDF hasil scan belum mendapat OCR otomatis. Dokumen terenkripsi tidak otomatis dibuka. Pembuatan DOCX/PDF/XLSX/PPTX/MD memakai layout dasar; bukan desain presentasi profesional. Rumus yang diberikan sebagai teks Excel diperlakukan sebagai data. Tata letak kompleks dan shaping Arab pada PDF perlu diperiksa manual.

### Filesystem & memori

- “Cari file proposal di folder yang gue izinkan.”
- “Buat file catatan rapat di folder kerja.”
- “Ingat bahwa nama panggilan gue Bara dan gue suka roleplay.”
- “Apa yang lo ingat tentang Bara?”
- “Hapus memori tentang kesukaan roleplay gue.”

Memori ini terpisah dari chat lama dan catatan. Tidak otomatis mengekstrak semua riwayat. Tersimpan lokal dan bertahan setelah restart. File boleh dibaca/ditulis/dipindahkan dalam folder izin; tidak ada tool shell bebas. Lepas folder dari daftar lalu simpan untuk mencabut akses.

### openWakeWord

1. Matikan percakapan hands-free dan mode iPhone dulu.
2. Buka Pengaturan → Wake word lokal → **Simpan & tunggu wake word**.
3. Tunggu status siap, lalu ucapkan **“Hey Jarvis”**. Model bawaan berbahasa Inggris.
4. Setelah terpicu, ABUD menutup pendengar wake lalu memulai percakapan hands-free biasa. Mikrofon tidak direkam ke file oleh fitur ini.
5. Stop menghentikan percakapan. Untuk menunggu wake lagi, aktifkan kembali lewat Pengaturan. Tidak otomatis aktif ulang setelah Stop.

“Hey ABUD” **belum dilatih**. Kolom ONNX disediakan untuk model kustom yang kompatibel. Saat menunggu digunakan mikrofon default Windows; sesi ngobrol mengikuti mikrofon pilihan ABUD. Deteksi wake lokal; transkripsi percakapan dan suara masih melalui API yang sudah dipakai.

## 4. Jan — pilihan chat lokal

Repo: https://github.com/menloresearch/jan
Dokumentasi: https://docs.jan.ai/desktop/api-server

1. Pasang Jan dari sumber resminya.
2. Unduh model chat lokal di Jan. Untuk RAM 32 GB / RTX 3060 Ti 8 GB, titik awal pengujian yang masuk akal adalah model sekitar 7–8B dengan kuantisasi 4-bit; kecocokan akhir bergantung model, context length, dan GPU offload. Jangan anggap semua model 8B pasti muat penuh di VRAM.
3. Uji chat bahasa Indonesia langsung di Jan. Pilih model dengan dukungan tool calling jika ingin skill, bukan hanya percakapan.
4. Buka Jan → Settings → Local API Server, pilih model, klik Start Server. Default `http://127.0.0.1:1337/v1`.
5. Di ABUD pilih penyedia **Jan lokal**, isi model ID persis sesuai Jan, port 1337 (atau port yang dipakai), dan API key Jan jika dikonfigurasi. Ini bukan Groq key.
6. Klik **Simpan & tes Jan**. Tes menampilkan daftar model; uji obrolan sesudahnya untuk membuktikan model bisa menjawab.
7. Bila Jan berhenti, ABUD melaporkan koneksi gagal; tidak diam-diam pindah cloud. Kembali ke Groq lewat dropdown bila dibutuhkan.

Jan hanya mengganti **chat**. STT hands-free tetap Groq, TTS tetap Fish Audio, vision tetap Groq. ABUD belum menjadi sepenuhnya offline. Jika Jan diarahkan ke provider remote, chat tersebut juga tidak lokal.

## 5. Upscayl — perbesar gambar

Repo/unduhan: https://github.com/upscayl/upscayl
Mesin CLI: https://github.com/upscayl/upscayl-ncnn

1. Pasang Upscayl dan coba satu gambar langsung di aplikasinya untuk memastikan driver/GPU bekerja.
2. Di ABUD pilih executable **upscayl-bin.exe**, bukan launcher GUI Upscayl. Cari di folder instalasi/resources/bin (lokasi dapat berbeda antarrilis).
3. Pilih folder models yang memuat `upscayl-standard-4x.param` dan `.bin`.
4. Simpan. Taruh gambar pada folder yang diizinkan.
5. Coba: “Perbesar gambar D:\ABUD-Documents\foto.png 4 kali pakai Upscayl.”

Output PNG baru; gambar asal tidak diubah. CLI GPU memerlukan Vulkan yang bekerja. Memperbesar gambar bukan jaminan mengembalikan detail asli pada foto buram. Opsi 2/3/4 diteruskan ke mesin; periksa dimensi aktual bila model/CLI membatasi skala. Batas pekerjaan 10 menit. Tidak diuji pada RTX fisik di lingkungan pengembangan.

## 6. Buzz — transkripsi file

Repo: https://github.com/chidiwilliams/buzz
CLI: https://github.com/chidiwilliams/buzz/blob/main/docs/docs/cli.md

1. Pasang Buzz dan uji impor audio melalui aplikasinya.
2. Pilih executable Buzz yang mendukung perintah `add` pada Pengaturan ABUD. Simpan.
3. Contoh: “Transkripsikan D:\ABUD-Documents\rekaman.mp3 pakai Buzz dalam bahasa Indonesia.”
4. ABUD memakai faster-whisper small, menunggu ekspor TXT, lalu membaca hasilnya. Unduhan model pertama kali membutuhkan internet. File panjang dapat melebihi batas 10 menit.

Ini transkripsi **file**, belum pengganti mikrofon hands-free Groq. Dukungan GPU mengikuti distribusi Buzz dan dependensinya; tidak dipaksakan CUDA. Jika Buzz meneruskan pekerjaan ke instance GUI yang sudah berjalan, Stop di ABUD tidak menjamin antrean di GUI ikut berhenti; hentikan pekerjaan di Buzz bila masih berjalan.

## 7. Meetily — baca transkrip rapat

Repo: https://github.com/Zackriya-Solutions/meetily
API: https://docs.meetily.ai/developers/enable-and-connect

Versi gratis: ekspor transkrip/hasil rapat menjadi TXT/MD/DOCX ke folder izin ABUD, lalu minta skill dokumen membacanya.

Koneksi langsung: dokumentasi resmi mensyaratkan **Meetily Pro 1.11+ dan lisensi/trial aktif**. Di Meetily aktifkan Automation API serta “Allow the CLI on this computer”. Pilih `meetily-pro` CLI di Pengaturan ABUD, simpan, tes meetily. ABUD menjalankan MCP `--read-only` ke loopback 127.0.0.1:8420. Tidak mengubah meeting atau memulai rekaman.

Contoh: “Cari rapat komunitas di Meetily, baca transkripnya dan ringkas keputusan rapat.” API ini tidak dipalsukan pada versi gratis. Mengaktifkan konektor ABUD tidak membeli lisensi atau memasang Meetily.

## 8. iPhone, layar, suara

Fitur v0.3/v0.4 ikut patch: companion HTTPS satu Wi-Fi, pairing token, chat/voice dari iPhone ke PC, baca layar saat diminta, pencarian YouTube/Google, pengetikan Windows. Ikuti `PANDUAN_IPHONE.md` untuk sertifikat dan pairing. PC harus menyala; browser iPhone harus foreground untuk mikrofon. Perintah skill berjalan di PC, bukan mengendalikan layar iPhone.

Membaca file lewat chat cloud dapat mengirim teks dokumen tersebut ke provider chat; screenshot vision dikirim ke Groq. Wake/memori tersimpan lokal tidak berarti semua alur ABUD offline.

## 9. Buat EXE setelah berhasil diuji

```powershell
Set-Location "D:\ABUD-Update\abud-os"
npm.cmd run dist:portable
```

EXE ada dalam folder `release`. Runtime skill tetap eksternal di AppData: memindahkan EXE ke PC lain tidak membawa Node, Python, model, atau aplikasi pendukung.

## 10. Pengujian dan pemulihan

Pengujian pengembangan: unit/regresi; server MCP files/memory/browser nyata; baca/tulis file dan pembatasan path; memori lintas restart; pembuatan lima format dokumen; Jan lewat API tiruan; Electron UI+IPC; wake event sintetis; simulasi iPhone/hands-free/screenshot. Tidak ada pengujian perangkat Windows/iPhone fisik, GPU RTX, API cloud berbayar, atau akurasi wake asli. Setup PowerShell perlu verifikasi pada Windows pengguna.

Backup source otomatis berada pada `abud-os\patch-backups\v0.5.0-...`. Jangan hapus sebelum patch terbukti berjalan. Jika gagal build, simpan error lengkap. Jangan menyalin backup sebagian saat app masih berjalan; folder backup mencakup file lama yang diganti, bukan salinan source lengkap. Runtime dan model yang dipasang setup terpisah dari rollback source.

Sumber tambahan: https://github.com/microsoft/playwright-mcp ; https://github.com/microsoft/markitdown ; https://github.com/dscripka/openWakeWord ; https://github.com/modelcontextprotocol/servers .
