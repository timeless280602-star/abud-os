# Kotak masuk terpadu (F15) dan Pemantau event (F18)

## Kotak masuk
Tab **Kotak masuk** (ikon baki di sidebar) mengumpulkan:
- pengingat yang berbunyi,
- tugas antrean yang selesai atau perlu perhatian,
- hasil rutinitas ABUD Home,
- aksi dari perangkat tepercaya (kunci layar, Emergency Stop, dll.),
- temuan pemantau,
- email Gmail yang belum dibaca, saat pemilik menekan **Ambil email Gmail** (perlu Google Workspace terhubung; hanya 5 terbaru, subjek + cuplikan).

Disimpan di `inbox.json` di data ABUD (maks. 300 item, mode file pemilik saja). Tidak dikirim ke mana pun. Bisa disaring per sumber, ditandai dibaca, dan yang sudah dibaca bisa dihapus.

Belum: WhatsApp, Telegram, email selain Gmail, dan sinkron kotak masuk ke HP.

## Pemantau
Tambah dengan kalimat biasa di tab Kotak masuk:

| Contoh | Yang dipantau |
|---|---|
| "pantau folder Downloads, kabari kalau ada file PDF baru" | file baru di folder yang **sudah diizinkan** di Pengaturan → Skills (ekstensi opsional) |
| "kabari kalau pintu depan tidak terkunci" | perangkat ABUD Home: tidak terkunci, terbuka, menyala, atau tidak terhubung |
| "beri tahu kalau pemakaian listrik di atas 1,5 kW" | total daya terukur dari sensor ABUD Home |
| "kabari kalau RAM di bawah 2 GB" | RAM bebas PC |
| "kabari kalau ada tugas yang gagal" | antrean tugas ABUD |

Aturan:
- Pemantau hanya memberi tahu (kotak masuk + notifikasi). Tidak pernah menjalankan tindakan.
- Pengamatan pertama adalah patokan, jadi kondisi yang sudah ada tidak langsung dilaporkan.
- Ambang (daya, RAM) memberi tahu sekali saat terlewati dan aktif lagi setelah kembali normal (daya: 10% di bawah ambang; RAM: 0,5 GiB di atas).
- Sumber yang tidak terbaca di satu putaran (folder dilepas, Home Assistant terputus) dilewati, bukan dianggap kosong.
- Cek setiap 30 detik selama ABUD terbuka, maks. 20 pemantau, disimpan di `monitor-rules.json`.

## Tes
`tests/monitor-inbox.test.ts` (6) dan `npm run test:inbox` (Electron, timer nyata ±70 detik: folder tak diizinkan ditolak, PDF baru dilaporkan dan PNG diabaikan, pengingat masuk kotak masuk, tandai semua dibaca lewat UI). Di sandbox Linux tanpa layar, bunyi alarm cadangan (beep) dan notifikasi desktop membuat Electron crash, jadi keduanya di-stub di tes ini; di Windows alarm memakai pemutar WAV.
