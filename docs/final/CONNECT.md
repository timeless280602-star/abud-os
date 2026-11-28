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

## Sinkron HP ↔ PC
PC adalah sumber kebenaran. HP tepercaya menarik perubahan sejak kursor terakhir (`syncPull`) dan menyimpannya di IndexedDB `abud-sync`, jadi daftar tetap terlihat saat PC tidak terjangkau.
- Yang dibagikan: percakapan (50 terbaru, 30 pesan terakhir, maks. 4000 karakter per pesan) dengan izin **Memori pribadi**; tugas dan pengingat dengan izin **Tugas di PC**. Kunci API dan pengaturan tidak pernah dibagikan.
- Setiap item punya id tetap, versi yang naik saat isinya berubah, dan SHA-256 yang dicek HP sebelum disimpan. Hapus dikirim sebagai tombstone.
- Kursor = {epoch, seq} dan terikat pada jenis data yang diizinkan: PC restart atau izin berubah membuat HP sinkron penuh dan mengganti cache.
- Tulis dari HP (`syncWrite`): tambah pengingat, jeda/lanjut/batal tugas. Setiap tulisan membawa opId; tulisan yang dikirim ulang mengembalikan hasil pertama tanpa jalan dua kali. Kontrol tugas membawa versi yang dilihat HP; versi usang = konflik, tidak ada yang berubah.
- Saat PC tidak terjangkau, tulisan masuk antrean HP dan dikirim saat sinkron berikutnya. Jawaban (berhasil atau ditolak) menghapusnya dari antrean.
- Sinkron antar-PC, file, dan edit chat dari HP belum ada.

## Kontrol PC terbatas
Izin terpisah **Kontrol PC terbatas** (`computer:control`), mati secara bawaan. Dari HP: lihat status PC (OS, RAM bebas, lama menyala, ABUD sibuk/terkunci), kunci layar, volume naik/turun, bisukan, putar/jeda media, dan Emergency Stop ABUD (ketuk dua kali). Setiap aksi dipetakan ke perintah tetap tanpa shell (Windows: `rundll32 LockWorkStation` dan tombol media; macOS: `pmset displaysleepnow` dan `osascript` volume; Linux: kunci layar saja), dibatasi satu aksi per detik per perangkat, dicatat, dan memunculkan notifikasi di PC. Lanjut setelah Emergency Stop hanya dari PC. Membuka aplikasi, mengetik, melihat layar, dan terminal tidak tersedia dari HP. Perintah OS belum diuji di Windows/macOS nyata; e2e berjalan di Linux tanpa menekan kunci layar.

## Tes
`tests/trusted-devices.test.ts` (12), `tests/connect-bridge.test.ts` (4, HTTPS nyata di loopback), `npm run test:connect` (Electron/Chromium: QR → pairing → chat bertanda tangan → reload → reconnect → izin file ditolak → sinkron tugas/pengingat/chat → jeda tugas dari HP → pengingat diantrekan saat bridge mati lalu terkirim tepat sekali → kontrol PC ditolak tanpa izin, lalu Emergency Stop dua ketukan dari HP dan lanjut dari PC → cabut). `tests/pc-control.test.ts` (5). `tests/connect-sync.test.ts` (7).
