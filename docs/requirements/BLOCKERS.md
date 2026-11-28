# Blockers

| ID | Blocker | Dampak | Yang dibutuhkan | Pemilik |
|---|---|---|---|---|
| BL-01 | Tidak ada Mac | DMG macOS tidak bisa diverifikasi | Mac fisik atau tetap "belum diverifikasi" | bara |
| BL-02 | NSIS setup belum diuji di Windows nyata | Installer setup belum siap rilis | Build CI (A-05) + uji di PC bara (L-02) | Claude + bara |
| BL-03 | Belum ada info Home Assistant/perangkat rumah | ABUD Home hanya simulator | Apakah bara punya HA, TV, AC pintar? Token ditempel di app | bara |
| BL-04 | Uji HP nyata butuh bara hadir | Pairing/Connect belum terverifikasi | Waktu bara + HP di Wi-Fi yang sama | bara |
| BL-05 | Remote Connect butuh relay | Akses dari luar rumah belum bisa | Detail VPS/domain + persetujuan C-03 | bara |
| BL-06 | Login GitHub di PC | RC tidak bisa push sendiri | Satu kali login Git Credential Manager (L-01) | bara |
| BL-07 | Login Google untuk UAT | Gmail/Calendar hanya diuji tiruan | Bara login sendiri (C-04) | bara |
| BL-08 | Re-autentikasi kuat belum ada | Buka kunci selalu ditolak | Desain re-auth (PIN/Windows Hello) di P2 | Claude |
| BL-09 | Klien native iOS/Android | Butuh akun developer berbayar | Keputusan bisnis bara (D-06) | bara |
