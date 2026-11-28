# Patch ABUD OS v0.3.0 (untuk source v0.2.0)

Isi: bahasa transkripsi otomatis/Indonesia/Inggris/Arab, preferensi panggilan/gaya/panjang respons yang tersimpan, interupsi suara PC opsional, dan halaman pendamping iPhone satu Wi-Fi melalui HTTPS + pairing.

## Langkah pemasangan di Windows

1. Tutup seluruh jendela ABUD. Jika berjalan di tray, klik kanan ikon ABUD → Keluar. Jangan membuka EXE lama selama build/tes source baru.
2. Cadangkan data lokal. Di PowerShell biasa:

```powershell
$abudBackup = "D:\ABUD-Update\AppData-backup-" + (Get-Date -Format "yyyyMMdd-HHmmss")
Copy-Item -LiteralPath "$env:APPDATA\ABUD OS" -Destination $abudBackup -Recurse
```

Jika folder tidak ditemukan, hentikan dan cari lokasi data aplikasi sebelum melanjutkan. Backup source dilakukan otomatis oleh installer patch. Simpan backup AppData untuk rollback karena versi lama tidak mengenali preferensi baru.

3. Ekstrak `ABUD_OS_Patch_v0.3.0.zip` ke `D:\ABUD-Update`. Pastikan file ini ada:

```text
D:\ABUD-Update\ABUD_OS_Patch_v0.3.0\APPLY_PATCH.ps1
```

4. Cek lokasinya lalu terapkan patch:

```powershell
Test-Path "D:\ABUD-Update\ABUD_OS_Patch_v0.3.0\APPLY_PATCH.ps1"
```

Harus `True`. Jika `False`, folder hasil ekstrak mungkin bertingkat dua. Cari:

```powershell
Get-ChildItem "D:\ABUD-Update" -Filter APPLY_PATCH.ps1 -Recurse | Select-Object FullName
```

Pilih yang **v0.3.0**, kemudian:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\ABUD-Update\ABUD_OS_Patch_v0.3.0\APPLY_PATCH.ps1" -ProjectPath "D:\ABUD-Update\abud-os"
```

5. Installer memeriksa hash dasar/payload sebelum mengganti file dan menyimpan backup source. Jika muncul `Source berbeda`, jangan paksa salin payload: kirim error dan nama file. Patch ini untuk v0.2.0, bukan v0.1.0/Checkpoint_01 atau folder EXE.
6. Jalankan satu per satu; lanjut hanya jika perintah sebelumnya berhasil:

```powershell
Set-Location "D:\ABUD-Update\abud-os"
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd start
```

Gunakan Node.js 24.x LTS yang sudah dipakai sebelumnya. `npm ci` memerlukan internet untuk dependensi sertifikat tambahan. Jangan mengetik awalan prompt `PS C:\...>`.

7. Di Pengaturan, pastikan `Model TTS` tetap `drama-3` jika itu pilihan lo, dan `Voice reference ID` tetap `612b878b113047d9a770c069c8b4fdfe`. Jangan kosongkan key tersimpan; kolom key kosong berarti mempertahankan key lama.
8. Pilih bahasa ucapan **Otomatis / multibahasa**. Untuk kalimat Arab/Inggris pendek yang salah terdeteksi, pilih bahasa manual. Bahasa otomatis menghilangkan pemaksaan bahasa Indonesia pada STT; tidak menjamin setiap aksen atau campuran bahasa sempurna.
9. Isi **Memori preferensi** lalu klik **Simpan pengaturan**. Data dapat diedit/dikosongkan lewat panel ini dan tetap ada setelah restart. Bukan ekstraksi otomatis semua fakta dari riwayat.
10. Interupsi suara default **mati**. Untuk mencoba, pakai headset, centang **Interupsi suara saat ABUD berbicara**, simpan, mulai ngobrol, lalu bicara saat ABUD membacakan respons. Suara akan berhenti dan ucapan baru diproses. Ini VAD energi dengan echo cancellation, bukan pemisahan suara manusia/TV. Jika sering terpotong sendiri, matikan fitur.
11. Untuk iPhone, buka `PANDUAN_IPHONE.md` di ZIP atau folder source dan ikuti pemasangan sertifikat serta pairing.

## Membuat portable baru setelah tes berhasil

Tutup aplikasi dari `npm start`, lalu:

```powershell
Set-Location "D:\ABUD-Update\abud-os"
npm.cmd run dist:portable
```

Hasil: `D:\ABUD-Update\abud-os\release\ABUD-OS-0.3.0-Portable-x64.exe`. Pakai EXE **0.3.0**, bukan EXE lama. Patch hanya berisi source; EXE tidak disertakan.

## Rollback

Tutup ABUD. Cara paling jelas: ekstrak ulang source v0.1.0 ke folder baru, terapkan patch v0.2.0, lalu build versi itu. Jangan mencampur dependensi/build lama dengan source baru. Cadangkan AppData terbaru, lalu pulihkan backup AppData sebelum v0.3.0 jika ingin menjalankan v0.2.0 (perubahan chat setelah backup tidak ikut pada data lama). Jika memakai backup source otomatis, pulihkan semua file lama dan hapus file baru sesuai `changed-files.json`, kemudian `npm.cmd ci` dan build ulang. Jangan hapus folder backup sebelum verifikasi.

## Pengujian dan batas

58 tes unit/integrasi, build TypeScript/Vite/Electron, smoke desktop/IPC, hands-free standar dan interupsi dengan mikrofon sintetis. Companion diuji lewat HTTPS lokal dan UI mobile otomatis. API provider memakai fixture dalam pengujian; key akun lo tidak tersedia di lingkungan pengembangan. Windows native, Safari iPhone fisik, pemasangan sertifikat dan kualitas aksen aktual masih perlu tes perangkat lo.

Interupsi saat ini untuk pembacaan suara PC; iPhone menggunakan giliran bicara supaya tidak menangkap speaker sendiri. Di iPhone, halaman harus aktif dan layar tidak dikunci. Tidak ada akses Siri/background atau remote di luar Wi-Fi dalam patch ini.
