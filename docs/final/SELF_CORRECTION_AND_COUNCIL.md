# Kedalaman berpikir (F01), Koreksi diri (F02), Dewan ahli (F04)

## Kedalaman berpikir adaptif
Setiap permintaan mendapat kedalaman cepat, seimbang, atau mendalam. Isyarat eksplisit menang ("jawab singkat saja", "pikirkan matang-matang", "langkah demi langkah"); tanpa isyarat, tingkat kompleksitas yang sudah ada menentukan. Input suara dibatasi sampai seimbang kecuali diminta mendalam.

| Kedalaman | Groq reasoning effort | Token Groq (percakapan / chat) | Anggaran lokal | Qwen3 |
|---|---|---|---|---|
| cepat | low | 1536 / 768 | ×0,5 | /no_think |
| seimbang | low | 1536 / 1024 | ×1 | — |
| mendalam | medium | 2048 / 2048 | ×1,5 (tetap dibatasi RAM) | /think |

Kedalaman dan alasannya dicatat di Aktivitas ("Kedalaman berpikir"). Effort "high" sengaja tidak dipakai agar kuota Groq Free tidak cepat habis.

## Koreksi diri
Setelah model menjawab (Groq maupun Ollama), ABUD memeriksa jawaban secara lokal, tanpa panggilan model tambahan dan tanpa biaya:

| Cek | Contoh yang ditandai |
|---|---|
| Hitungan `a op b = c` (format angka Indonesia dan Inggris, urutan operasi) | `3 x 45.000 = 125.000` → seharusnya 135.000 |
| Klaim sudah melakukan tindakan padahal tidak ada tool yang berhasil di giliran itu | "Sudah saya simpan ke catatan" |
| Tautan yang tidak berasal dari pertanyaan atau hasil tool | URL yang dikarang model |
| Jawaban berbahasa Inggris untuk pertanyaan berbahasa Indonesia | — |

Temuan ditambahkan di akhir jawaban sebagai "Koreksi ABUD (cek otomatis)" dan dicatat di Aktivitas. Teks asli tidak diubah diam-diam. Bisa dimatikan di Pengaturan → Model ("Koreksi diri").

Belum: kritik oleh model kedua dan penulisan ulang otomatis (butuh inferensi tambahan; ditunda sampai latensi di PC nyata diukur).

## Dewan ahli
`/council <pertanyaan>` atau "Bud, minta pendapat dewan ahli: …" (teks desktop, Ollama lokal, setelah persetujuan di dialog).

1. Tiga sudut pandang menjawab terpisah (tidak saling melihat): Analis, Skeptis, dan praktisi sesuai topik (keuangan/bisnis, perangkat lunak, akademik, atau lapangan).
2. Jika pertanyaan berisi pilihan ("Postgres atau SQLite?"), setiap ahli wajib memilih salah satu dalam JSON. Suara dan bobot keyakinan dihitung oleh kode; jawaban yang tidak sesuai format dihitung abstain, tidak ditebak.
3. Moderator menerima posisi para ahli sebagai data dan menulis Kesepakatan, Perbedaan, Rekomendasi, Yang perlu dicek.

Semua peran memakai model lokal yang sama, tanpa tool, internet, riwayat, atau tindakan. Hasilnya cara menampilkan perbedaan pendapat, bukan verifikasi independen, dan hasil itu tampil di panel laporan workspace (tidak disimpan sebagai pesan chat, sama seperti hasil lokal lain).

## Tes
`tests/thinking.test.ts` (4), `tests/self-check.test.ts` (8), `tests/expert-council.test.ts` (6), `npm run test:intelligence` (Electron: isyarat "pikirkan matang-matang" menaikkan effort ke medium dan token ke 2048; jawaban Groq tiruan mendapat catatan koreksi, setelan mematikannya; dewan ahli dengan model lokal tiruan, 4 inferensi, suara 2–1). Belum diuji dengan model nyata.
