# Implementation Roadmap

Urutan mengikuti Direktif Master (D5). Setiap langkah: implementasi → tes → checkpoint (commit + push) → perbarui registri.

| Prioritas | Paket kerja | Isi | Bergantung pada | Izin |
|---|---|---|---|---|
| P0 | Audit dan registri | Registri 3.475 butir, matriks 26 fitur, laporan otorisasi | — | A-01, A-06 |
| P1.1 | Trusted devices | Tes registri pairing ECDSA P-256 (ditulis, belum dites), persistensi terenkripsi | — | A-01 |
| P1.2 | Request bertanda tangan | Pasang autentikasi di PhoneBridge; kunci WebCrypto non-extractable di klien HP; izin per perangkat | P1.1 | A-01 |
| P1.3 | Manajemen perangkat | UI pairing QR + kode 8 digit, daftar, ganti nama, tangguhkan, cabut | P1.2 | A-01 |
| P1.4 | Remote Connect (desain + uji lokal) | Relay E2E terenkripsi standar, routing hybrid LAN→remote, uji di localhost | P1.2 | C-02 (deploy: C-03 terpisah) |
| P2.1 | Household | Anggota rumah, peran, alias, memori rumah, UI | P1.3 | A-01 |
| P2.2 | Scene editor + rutinitas lokal | Editor scene, compiler perintah bersyarat → rutinitas lokal dengan pratinjau | P2.1 | A-01 |
| P2.3 | Re-autentikasi kuat | PIN/Windows Hello untuk aksi berisiko tinggi | P2.1 | A-01 |
| P2.4 | Energi + home hub | Laporan daya dari sensor HA, mode edge/offline | P2.2 | A-01 |
| P2.5 | Uji perangkat nyata | Home Assistant bara | P2.1 | B-01, L-03 |
| P3 | Cross-device | Sinkronisasi percakapan/tugas antar perangkat, kontrol PC jarak jauh dengan izin | P1 | A-01, L-06 |
| P4 | Core intelligence | F01 thinking depth, F02 self-correction, F04 council | — | A-01 |
| P5 | Voice | Wake word lokal (F06), uji latensi hardware | — | A-01, L-04 |
| P6 | Memory | Konsolidasi, versi, lupa terjadwal | — | A-01 |
| P7 | Professional | Workspace per profesi, sitasi terverifikasi | — | A-01 |
| P8 | Productivity | F09, F11, F12, F14, F15, F16, F18, F23, F24, F25 | P1–P4 | A-01, A-04 |
| P9 | Commercial | Lisensi, onboarding; tanpa layanan berbayar | keputusan bara | D-06 |
| P10 | Validasi akhir | Installer, audit keamanan, laporan final | semua | A-05, L-02 |
