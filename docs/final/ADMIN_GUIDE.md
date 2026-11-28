# Panduan Admin ABUD OS

Untuk pemilik PC yang mengelola instalasi, data, keamanan, dan pemulihan.

## Lokasi data
| OS | Folder data |
|---|---|
| Windows | `%APPDATA%\ABUD OS` |
| macOS | `~/Library/Application Support/ABUD OS` |

Isi penting:
| File | Isi | Terenkripsi |
|---|---|---|
| personal-memory.bin | Memori pribadi | Ya (safeStorage OS) |
| owner-pin.bin | PIN pemilik untuk tindakan berisiko | Ya |
| trusted-devices.bin | Kunci publik HP tepercaya dan izinnya | Ya |
| home-config.bin | Konfigurasi dan token perangkat rumah | Ya |
| calendar-vault.bin | Token kalender/Google | Ya |
| usage.json | Catatan pemakaian token (tanpa isi pesan) | Tidak |
| studio.json, skill-output/ | Daftar dokumen Studio dan file hasilnya | Tidak |
| file-index.json | Indeks file dari folder yang diizinkan (maks. 1500 karakter per file) | Tidak |
| inbox.json, monitor-rules.json, reminders.json, task-queue.json | Kotak masuk, aturan pemantauan, pengingat, antrean tugas | Tidak |
| imported-skills.json, templates.json | Skill dan template pengguna | Tidak |

Bila enkripsi OS tidak tersedia, ABUD menolak menyimpan rahasia dan pairing HP, bukan menyimpannya polos.

## Cadangan dan pemulihan
- Tutup ABUD, lalu salin seluruh folder data. File `.bin` hanya bisa dibuka di akun OS yang sama, jadi cadangan untuk PC lain tidak membawa rahasia (kunci API dan pairing HP perlu diulang).
- Pemulihan: tutup ABUD, kembalikan folder, buka lagi. Lihat ROLLBACK_GUIDE.md untuk kembali ke versi aplikasi sebelumnya.
- Pengaturan → Data Lokal menyediakan hapus seluruh riwayat, hapus API key, dan reset pengaturan. Belum ada tombol ekspor; cadangkan dengan menyalin folder data.
- Riwayat percakapan lokal tidak dienkripsi. Lindungi akun OS dengan kata sandi.

## Kunci API dan akun
- Groq API key diisi di Pengaturan → AI & Model dan disimpan terenkripsi. Jangan menaruh kunci di chat, catatan, atau file teks.
- Google dihubungkan lewat OAuth lokal di Pengaturan → Integrations. Cabut akses kapan saja dari akun Google.
- Batas harian panggilan Groq dapat diatur; tidak ada layanan berbayar dan tidak ada top-up otomatis.

## Izin dan keamanan
- Pengaturan → Tools & Izin: matikan kemampuan yang tidak dipakai. Tindakan berisiko meminta konfirmasi; tindakan paling berisiko meminta PIN pemilik.
- Emergency Stop menghentikan tindakan otomatis. Saat aktif, hanya tampilan status yang tetap jalan.
- Folder untuk skill dan pencarian file harus diizinkan satu per satu dan bisa dicabut. Indeks file mengikuti izin terkini.
- Skill dari galeri atau paket impor diperiksa Skill Guardian dan meminta konfirmasi sebelum dipasang.
- HP tepercaya: tangguhkan atau cabut di Pengaturan → Mobile. Bridge HP hanya aktif saat pairing dinyalakan.

## Pemeriksaan kesehatan (untuk pengembang)
Dari folder SOURCE:
- `npm test`: unit test (Vitest).
- `npm run eval`: suite evaluasi pemahaman bahasa Indonesia, hitungan, dan keamanan; menulis docs/final/EVALUATION_REPORT.md.
- `npm run bench:context`: benchmark konteks.
- Smoke test Electron memakai folder data terpisah lewat variabel `ABUD_TEST_DATA`, jadi tidak menyentuh data asli.

## Pembaruan
Installer belum ditandatangani (keputusan D-06 tertunda). Selalu cocokkan SHA256 file dengan SHA256SUMS.txt sebelum memasang. Rilis publik (D-02) dan server Remote Connect (C-03) belum diputuskan.
