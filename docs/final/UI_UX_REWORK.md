# UI/UX Rework

Bukti visual: `EVIDENCE/screenshots/` (aplikasi Electron asli di Xvfb, state disuntik lewat kanal IPC `abud:event` yang sama dengan runtime, plus perintah chat nyata).

| Sebelum | Sesudah |
|---|---|
| Inti 2D statis | 3D Intelligence Core reaktif state + avatar holografik (toggle Core/Avatar) |
| Laporan workspace tertimpa error Ollama | Laporan tetap; jawaban follow-up tampil di blok "ABUD · TENTANG HASIL INI" |
| Semua kegagalan = "Ollama belum siap" | Alasan spesifik (Ollama tidak berjalan, RAM, tidak ada model, backend mati) |
| Tidak ada visibilitas langkah agent | Agent Center: ledger langkah live, riwayat tindakan, konteks aktif + tombol "Lupakan konteks" |
| Ikon modul biru off-brand, eyebrow ganda | Diselaraskan ke crimson, duplikasi dihapus |
| Pengaturan tanpa kategori tampilan | Kategori "Tampilan": mode visual, kualitas, intensitas animasi, kurangi animasi, mode diagnostik |

Iterasi QA visual yang dilakukan: halo hitam opak di belakang core → billboard glow alfa; core tercuci coral → NoToneMapping + shader obsidian; filamen shader terbalik (seluruh bola merah) → rumus jarak iso-line diperbaiki; avatar bentuk telur → proporsi rahang/hidung + wireframe kontur 3/4; font inline diblokir CSP → inline dimatikan.
