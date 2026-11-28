# Remote Connect — desain (P1.4)

Tujuan: perangkat tepercaya bisa memakai ABUD di PC dari luar rumah, tanpa kriptografi buatan sendiri, tanpa biaya, tanpa deploy infrastruktur yang belum disetujui.

## Opsi

| Opsi | Cara | Kripto | Biaya / infrastruktur | Status |
|---|---|---|---|---|
| A. VPN pribadi (Tailscale / WireGuard) | PC dan HP berada di jaringan WireGuard yang sama; HP membuka `https://<ip-vpn-pc>:3210` | WireGuard (standar) + TLS bridge + tanda tangan ECDSA per request | Tanpa server ABUD. Tailscale gratis untuk pemakaian pribadi (akun pihak ketiga); WireGuard murni butuh port/router | **Diimplementasikan, mati secara bawaan** |
| B. Relay sendiri di VPS | PC dan HP sama-sama tersambung keluar ke relay; relay hanya meneruskan | Perlu E2E di atas relay (mis. TLS-in-WebSocket atau Noise) | VPS + domain, izin C-03 | Ditunda (butuh detail VPS dan persetujuan terpisah) |
| C. Layanan relay komersial | Relay pihak ketiga | Tergantung vendor | Biaya, data lewat pihak ketiga | Ditolak (aturan tanpa layanan berbayar) |

## Implementasi opsi A
- Pengaturan `connectOverlay` (Mobile → "Izinkan perangkat tepercaya terhubung dari luar rumah lewat VPN pribadi"). Bawaan mati.
- Saat pairing HP dinyalakan, bridge juga mendengarkan alamat 100.64.0.0/10 milik PC dan memasukkannya ke SAN sertifikat.
- `accessRoute()` memisahkan LAN dan remote. Remote hanya: alamat sumber overlay → host = alamat overlay PC.
- Lewat remote hanya `POST /api` bertanda tangan dari perangkat tepercaya. Kode sesi dan pairing baru ditolak, jadi pairing tetap harus di Wi-Fi yang sama.
- Request remote tercatat `lastMethod: remote`. Kebijakan rumah tetap memperlakukan semua request HP sebagai remote, jadi rumah "Local Only" menolaknya dan aksi berisiko tinggi tetap butuh konfirmasi di PC.

## Batasan yang jujur
- Belum diuji dengan Tailscale nyata atau HP di luar rumah. Sandbox tidak bisa membuat alamat 100.x, jadi routing diuji sebagai fungsi (`tests/connect-bridge.test.ts`).
- PC harus menyala, ABUD terbuka, dan pairing HP aktif.
- IPv6 Tailscale (fd7a:115c:a1e0::/48) belum didukung.

## Tes
`tests/connect-bridge.test.ts`: rentang overlay, rute remote hanya saat diaktifkan, host salah ditolak, LAN tetap berjalan.
