# ABUD Connect — perangkat tepercaya (LAN)

Status: TESTED (unit, HTTPS loopback, Electron/Chromium). Belum diverifikasi dengan HP fisik.

## Alur
1. Di PC: Pengaturan → Mobile → Aktifkan pairing HP → "Pasangkan perangkat baru (QR)".
2. QR berisi `https://<ip-lan>:3210/#pair=<challengeId>.<secret>`. Challenge berlaku 120 detik, sekali pakai, satu aktif sekaligus.
3. HP membuat kunci ECDSA P-256 lewat WebCrypto (non-extractable, disimpan di IndexedDB) dan menghapus `#pair` dari alamat.
4. HP mengirim kunci publik + bukti HMAC-SHA256(secret, publicKey + "\n" + nama).
5. PC menampilkan dialog dengan sidik jari kunci (16 hex). Pemilik menyetujui hanya jika sama dengan di HP.
6. Setiap permintaan berikutnya ditandatangani atas `deviceId, metode, path, waktu, nonce, SHA-256 body`. PC menolak replay (cache nonce), jam meleset > 60 detik, body diubah, perangkat ditangguhkan/dicabut, dan 10 kegagalan per menit.

## Izin
Default: chat, suara, lihat status rumah, rumah risiko rendah. File, tugas PC, memori, dan rumah risiko sedang/tinggi harus diberikan pemilik per perangkat. Aksi berisiko tinggi tetap butuh konfirmasi di PC (HP tidak bisa mengonfirmasi), jadi buka kunci tetap ditolak.

## Penyimpanan
`trusted-devices.bin` di data ABUD, dienkripsi `safeStorage` OS. Hanya kunci publik dan metadata. Jika enkripsi OS tidak tersedia, pairing ditolak.

## Batasan
- Bridge HP tetap hanya aktif saat pemilik menyalakan pairing di PC; perangkat tepercaya tidak perlu kode sesi baru.
- Chat dari HP memakai model lokal (Ollama) sesuai kebijakan privasi yang sudah ada.
- Pairing kode 8 digit tanpa QR, penemuan otomatis mDNS, dan Remote Connect (di luar LAN) belum.

## Tes
`tests/trusted-devices.test.ts` (12), `tests/connect-bridge.test.ts` (4, HTTPS nyata di loopback), `npm run test:connect` (Electron/Chromium: QR → pairing → chat bertanda tangan → reload → reconnect → izin file ditolak → cabut).
