# Authorization Registry

Status per 2026-11-28. Keputusan "Rekomendasi" adalah usulan; yang berlaku adalah keputusan bara yang tercatat di kolom terakhir.

Catatan platform: persetujuan di chat tidak bisa melewati pengklasifikasi auto-mode Claude Code atau prompt sistem operasi (UAC, firewall Windows, izin mikrofon, login Git Credential Manager, login Google). Langkah itu tetap muncul dan harus dijawab bara di perangkatnya.

## Kategori A — Rutin

| ID | Operasi | Cakupan | Risiko | Rekomendasi | Keputusan |
|---|---|---|---|---|---|
| A-01 | Ubah kode, tes, dokumentasi | Repo abud-os saja | Rendah | Setujui | Izin tetap (2026-11-28) |
| A-02 | Commit dan push ke main / branch fitur | timeless280602-star/abud-os | Rendah, bisa di-revert | Setujui | Izin tetap (2026-11-28) |
| A-03 | Jalankan tes, typecheck, build di cloud | Container sesi | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |
| A-04 | Tambah dependensi npm open-source gratis (MIT/Apache/BSD) | package.json | Rendah | Setujui, dicatat di THIRD_PARTY_NOTICES | Disetujui bara 2026-11-28 16:51 UTC |
| A-05 | Jalankan GitHub Actions (build NSIS/DMG di runner gratis repo publik) | Workflow repo | Rendah, tanpa biaya | Setujui; hasil tetap "belum diverifikasi" | Disetujui bara 2026-11-28 16:51 UTC |
| A-06 | Perbarui registri, roadmap, changelog tiap checkpoint | docs/ | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |

## Kategori B — Sistem lokal dan integrasi (PC bara, lewat Remote Control)

| ID | Operasi | Cakupan | Risiko | Rekomendasi | Keputusan |
|---|---|---|---|---|---|
| L-01 | Push branch fitur dari PC | Satu login Git Credential Manager oleh bara | Rendah | Setujui; bara login sendiri | Disetujui bara 2026-11-28 16:51 UTC |
| L-02 | Jalankan app terpaket untuk uji | Hanya dengan ABUD_TEST_DATA (profil uji terpisah) | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |
| L-03 | Penemuan perangkat pasif di LAN (mDNS/SSDP) | Baca saja, tanpa mengirim perintah ke perangkat | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |
| L-04 | Uji latensi loopback mikrofon/speaker | Suara uji, tanpa merekam percakapan | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |
| L-05 | Buka file Office hasil generate (baca saja) | Folder output uji | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |
| L-06 | Uji pairing HP nyata | HP bara, butuh bara hadir | Sedang | Setujui, dijadwalkan saat bara ada | Disetujui; dijalankan saat bara hadir |
| L-07 | Hentikan proses yatim (winget, ollama pull) | Proses yang dimulai ABUD/uji saja | Sedang | Setujui; pengklasifikasi bisa tetap memblokir | Disetujui bara 2026-11-28 16:51 UTC |
| B-01 | Hubungkan Home Assistant di LAN | Token ditempel bara di aplikasi ABUD, tidak lewat chat | Sedang | Setujui jika bara punya HA | Disetujui; dijalankan saat bara hadir |
| B-02 | Buka port Local Connect (firewall Windows) | LAN privat saja | Sedang | Setujui saat uji L-06 | Disetujui bara 2026-11-28 16:51 UTC |
| B-03 | Pakai model Ollama lokal yang terpasang | qwen3:4b, qwen2.5vl:7b | Rendah | Setujui | Sudah berjalan |

## Kategori C — Jaringan dan infrastruktur

| ID | Operasi | Cakupan | Risiko | Rekomendasi | Keputusan |
|---|---|---|---|---|---|
| C-01 | Panggilan ke layanan gratis yang sudah dipakai (Groq free, Fish free voice) | Tanpa kunci baru, tanpa top-up | Rendah | Lanjutkan seperti sekarang | Sudah berjalan |
| C-02 | Rancang dan uji relay Remote Connect secara lokal | Server uji di localhost/container, tanpa deploy | Rendah | Setujui | Disetujui bara 2026-11-28 16:51 UTC |
| C-03 | Deploy relay ke VPS/domain | Infrastruktur produksi | Tinggi | Tunda; butuh detail VPS/domain dan persetujuan terpisah | Ditunda |
| C-04 | Uji OAuth Google dengan akun bara | Bara login sendiri di jendela Google | Sedang | Setujui saat bara ada | Disetujui; dijalankan saat bara hadir |

## Kategori D — Sensitif dan berdampak tinggi

| ID | Operasi | Cakupan | Risiko | Rekomendasi | Keputusan |
|---|---|---|---|---|---|
| D-01 | Buka kunci pintu/akses masuk, matikan sistem keselamatan | Perangkat keamanan | Sangat tinggi | Tolak; tetap diblokir sampai re-autentikasi kuat ada | Tolak (aturan direktif) |
| D-02 | Rilis installer publik (GitHub Release) | Distribusi | Tinggi | Tunda sampai installer diverifikasi | Ditunda |
| D-03 | Layanan berbayar, kunci API baru, top-up | Biaya | Tinggi | Tolak | Tolak (NO AUTOMATIC TOP-UP) |
| D-04 | Data pasien ke penyedia model eksternal | Data kesehatan | Sangat tinggi | Tolak | Tolak (aturan direktif) |
| D-05 | Hapus data pengguna atau riwayat git | Data | Tinggi | Tolak kecuali diminta eksplisit | Tolak |
| D-06 | Sertifikat code signing / akun Apple Developer | Biaya | Sedang | Tunda; keputusan bisnis bara | Ditunda |
| D-07 | Menyentuh layanan produksi lain milik bara | Di luar proyek | Tinggi | Tolak | Tolak (aturan direktif) |

## Konfigurasi izin yang sempit (opsional, dilakukan bara)

Jika pengklasifikasi memblokir langkah yang sudah disetujui, bara bisa menambah aturan sempit di `.claude/settings.local.json` folder proyek di PC, misalnya:

```json
{ "permissions": { "allow": ["Bash(npm test*)", "Bash(npx vitest run*)", "Bash(git push -u origin local/*)"] } }
```

Jangan menambah aturan luas seperti `Bash(*)`.
