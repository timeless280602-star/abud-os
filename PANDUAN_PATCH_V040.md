# ABUD OS v0.4.0 — layar, pencarian Chrome, dan pengetikan

Patch kumulatif untuk source resmi v0.2.0 ATAU v0.3.0. Tidak perlu memasang v0.3.0 dahulu jika masih v0.2.0. Fitur iPhone, bahasa otomatis, memori preferensi, dan interupsi dari v0.3.0 ikut disertakan. API key, model suara, chat, serta catatan di AppData tidak disentuh installer.

## Pasang di Windows

1. Keluar dari ABUD termasuk tray. Cadangkan AppData sebelum memakai preferensi versi baru:

```powershell
$abudBackup = "D:\ABUD-Update\AppData-backup-" + (Get-Date -Format "yyyyMMdd-HHmmss")
Copy-Item -LiteralPath "$env:APPDATA\ABUD OS" -Destination $abudBackup -Recurse
```

2. Ekstrak ZIP ke `D:\ABUD-Update`. Pastikan `D:\ABUD-Update\ABUD_OS_Patch_v0.4.0\APPLY_PATCH.ps1` ada. Jangan memilih folder EXE sebagai ProjectPath.
3. Terapkan patch:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\ABUD-Update\ABUD_OS_Patch_v0.4.0\APPLY_PATCH.ps1" -ProjectPath "D:\ABUD-Update\abud-os"
```

4. Jalankan satu per satu, lanjut jika berhasil:

```powershell
Set-Location "D:\ABUD-Update\abud-os"
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd start
```

Gunakan Node 24.x LTS. Jika `Source berbeda` muncul, jangan salin paksa payload; kirim nama file/error agar perubahan lokal bisa disesuaikan. Backup source otomatis berada di `patch-backups\v0.4.0-...`.

5. Setelah tes berhasil, tutup aplikasi dan buat portable:

```powershell
npm.cmd run dist:portable
```

Hasil: `release\ABUD-OS-0.4.0-Portable-x64.exe`. Patch tidak membawa EXE besar.

## Baca layar

Buka Pengaturan → **LAYAR & KONTROL PC**:

- **Baca layar saat tugas membutuhkan** aktif secara default sesuai permintaan fitur ini; dapat dimatikan kapan saja.
- Pilih monitor yang ingin dibaca; default monitor utama. Untuk multi-monitor, pastikan Chrome berada di monitor yang dipilih.
- **Model vision Groq** default `qwen/qwen3.8-27b`, sesuai dokumentasi vision Groq saat pembuatan patch. Model chat dan TTS tetap milik lo. Jika akun lo tidak punya akses/model berubah, masukkan ID model vision yang tersedia di akun Groq. Model chat `openai/gpt-oss-20b` tidak dipakai untuk membaca gambar.
- Simpan pengaturan.

Contoh ucapan:

- `Bud, jelasin apa yang lagi gue lihat di layar.`
- `Baca error di layar ini, maksudnya apa?`
- `Cek hasil pencarian yang muncul sekarang.`

ABUD memanggil tool screenshot saat tugas memerlukannya, menyembunyikan jendelanya sebentar untuk memperlihatkan aplikasi di belakangnya, mengirim gambar ke Groq Vision, lalu menyusun jawaban. Tidak perlu mengirim screenshot manual atau menyetujui setiap pengambilan. Tidak ada perekaman/pemantauan layar terus-menerus. Gambar tidak ditulis ke disk; deskripsi/hasil yang masuk percakapan dapat tersimpan di riwayat.

Screenshot mencakup isi monitor: tutup password/API key atau informasi rahasia sebelum meminta baca layar. Gambar dikirim ke provider cloud; instruksi agar model menyamarkan rahasia dalam jawabannya bukan penyamaran gambar sebelum dikirim. Konten ber-DRM/layar terkunci mungkin kosong. Tulisan kecil bisa sulit terbaca; perbesar teks lalu ulangi.

## Chrome dan pencarian otomatis

Contoh:

`Buka YouTube dan search Bara Satu mimpi roleplay.`

ABUD membuka Google Chrome ke URL hasil pencarian:

`https://www.youtube.com/results?search_query=Bara+Satu+mimpi+roleplay`

Hasilnya langsung menjalankan pencarian di situs; bukan sekadar membuka homepage. Query dienkode sebagai parameter URL, bukan dijalankan sebagai perintah shell. Chrome harus terpasang di lokasi standar Program Files/LocalAppData.

Contoh lain:

- `Cari tutorial OBS Studio di Google.`
- `Buka youtube.com di Chrome.`

Jika **Otomatis cek layar setelah pencarian** aktif, ABUD menunggu sebentar lalu mencoba membaca layar untuk melihat apa yang muncul. Jika internet lambat, ada dialog cookie/login, atau browser ada di monitor lain, ABUD belum tentu melihat hasil. Minta `cek layar lagi` setelah halaman selesai dimuat. Jika vision gagal/model tidak tersedia, halaman pencarian tetap sudah dibuka; error analisis dikembalikan terpisah.

Patch ini belum memiliki agen yang mengklik semua tombol/menavigasi situs secara bebas. Pencarian otomatis memakai URL situs yang dikenal (YouTube/Google), sedangkan penjelasan memakai screenshot. Pilihan integrasi browser yang lebih lengkap ditawarkan terpisah untuk lo pilih.

## Mengetik ke kolom di Chrome / Notepad

1. Buka jendela Chrome atau Notepad tujuan.
2. Di Pengaturan → Layar & kontrol PC, pastikan **Izinkan mengetik atas perintah lo** aktif.
3. Klik **Muat jendela Chrome / Notepad**, pilih **Jendela tujuan pengetikan**. Pemilihan target berlaku langsung untuk sesi itu; opsi checkbox/model tetap memerlukan Simpan pengaturan.
4. Kembali ke kolom tujuan dan klik agar caret/kursor teks muncul. Untuk Chrome, pilih input/textarea yang ingin diisi.
5. Beri perintah lewat suara hands-free, misalnya `Ketik persis: Bara Satu mimpi roleplay`. Jika memakai input chat ABUD, helper mencoba mengembalikan fokus ke jendela target.
6. ABUD mengirim teks satu baris ke kolom tersebut, tanpa Enter/Tab dan tanpa mengirim form/pesan. Lihat hasil sebelum mengirim sendiri.

Jika belum memilih target dan perintah menyebut `Notepad` atau `Chrome`, ABUD dapat memilih otomatis hanya jika tepat satu jendela utama aplikasi itu ditemukan. Jika ada beberapa jendela, pilih secara eksplisit di Pengaturan. Daftar jendela mengikuti main window proses Windows; sebagian jendela Chrome tambahan mungkin tidak muncul. Target dihapus saat ABUD restart.

Batas saat ini:

- Maksimal 2.000 karakter, satu baris. Tanda seperti `{ENTER}`, `+`, `$`, atau `^` diperlakukan sebagai teks biasa, bukan shortcut.
- Hanya Chrome/Notepad. Bukan terminal, PowerShell, aplikasi Administrator, atau kontrol mouse bebas.
- Kolom password, kolom nonaktif/hanya-baca yang terdeteksi, atau fokus di luar target ditolak.
- Windows bisa menolak perpindahan fokus atau input ke aplikasi dengan izin berbeda. Klik kolom tujuan, lepaskan Ctrl/Alt/Shift/Windows, lalu coba lagi.
- Jika fokus berubah/Stop ditekan saat pengetikan, sebagian teks mungkin sudah masuk. Periksa hasil sebelum mengulang; jangan menjalankan retry otomatis.
- Modern Notepad/komponen web berbeda dapat mengekspos kontrol aksesibilitas berbeda. Kalau ditolak meskipun kursor benar, kirim pesan error dan nama aplikasi untuk penyesuaian.

## iPhone

Panduan pairing ada di `PANDUAN_IPHONE.md`. Perintah dari iPhone tetap bekerja terhadap **layar dan aplikasi PC**, bukan layar iPhone. Jaga kode pairing; matikan pairing untuk mencabut akses.

## Validasi dan batas pengujian

66 tes unit/integrasi, build TypeScript/Vite/Electron, smoke desktop, companion HTTPS, hands-free, serta alur screenshot → vision → jawaban melalui IPC nyata. Screenshot/provider/mikrofon pada smoke adalah fixture. Batas argument Chrome dan helper Windows diuji dengan mock proses agar teks tidak masuk perintah shell. Rantai sertifikat iPhone telah diuji di versi sebelumnya.

Pengambilan layar Windows nyata, fokus jendela, dan SendInput/PowerShell belum diuji di Windows fisik; fitur pengetikan perlu uji perangkat lo. Tidak ada key provider akun lo dalam lingkungan pengembangan, sehingga model/biaya/kualitas hasil harus diverifikasi dari aplikasi. Tidak mengklaim kontrol UI Windows/iPhone telah lolos pengujian fisik.

## Rollback

Tutup ABUD. Cadangkan AppData terbaru. Pulihkan source dari backup installer atau ekstrak ulang source dasar lalu terapkan versi patch lama yang dipakai sebelumnya. Hapus file yang baru ditambahkan sesuai manifest jika memulihkan source secara manual. Jalankan `npm.cmd ci` dan build ulang. Pulihkan backup AppData sebelum upgrade jika versi lama menolak preferensi baru; chat setelah backup tidak ikut pada backup lama.

Referensi implementasi: https://console.groq.com/docs/vision ; https://www.electronjs.org/docs/latest/api/desktop-capturer/ ; https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput
