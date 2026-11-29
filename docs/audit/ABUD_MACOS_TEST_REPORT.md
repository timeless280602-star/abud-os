# ABUD — macOS Test Report

Tanggal 29 Nov 2026 · commit `ceb91a1`. **Tidak ada Mac fisik.** Hasil macOS di bawah berasal dari CI GitHub atau analisis statis. Semua tes runtime Mac yang tersisa **NOT TESTED / BLOCKED** dan masuk daftar tes akhir bara.

## 1. Sudah teruji (CI GitHub, run 46213749697)
| Tes | arm64 (macos-15) | x64 (macos-15-intel) |
|---|---|---|
| `npm ci` | PASS | PASS |
| `npm test` (vitest, logika bersama) | PASS | PASS |
| `npm run test:workspace-context` | PASS | PASS |
| `npm run build` | PASS | PASS |
| `electron-builder --mac dmg` | PASS | PASS |
| ad-hoc codesign + verify + entitlement mic | PASS | PASS |
| launch smoke 25 detik (proses tidak crash) | PASS | PASS |

Catatan: launch smoke hanya membuktikan app tidak crash saat start di runner tanpa layar pengguna dan tanpa izin TCC; bukan bukti fitur berfungsi.

## 2. Belum teruji — prosedur untuk bara (Mac fisik)
Gunakan data uji terpisah: `ABUD_TEST_DATA=$(mktemp -d) open -a "ABUD OS"` atau jalankan biner langsung dengan variabel itu.

| # | Area | Status | Prosedur | Lulus bila |
|---|---|---|---|---|
| M1 | Instalasi & first launch | BLOCKED | buka DMG, seret ke Applications, klik kanan → Buka | app terbuka; tema & avatar tampil |
| M2 | Izin mikrofon | BLOCKED | mulai percakapan suara | prompt macOS muncul; setelah diizinkan, ABUD mendengar |
| M3 | Suara end-to-end | BLOCKED | "Abud, jam berapa sekarang?" | jawaban terdengar (Fish atau `say`) |
| M4 | Ollama di Mac | BLOCKED | pasang Ollama.app, tarik model kecil, chat | jawaban lokal; Settings menunjukkan model |
| M5 | Screenshot | BLOCKED | minta screenshot | prompt Screen Recording; gambar asli muncul |
| M6 | Analisis layar | **diperkirakan gagal** | "itu error apa di layar?" | saat ini ABUD menolak (gerbang win32) |
| M7 | Ketik ke app | **diperkirakan gagal** | "ketik halo di TextEdit" | saat ini tidak tersedia |
| M8 | Buka aplikasi | BLOCKED | "buka aplikasi Notes" | Notes terbuka |
| M9 | Akses penuh file | BLOCKED | izinkan, "cari file laporan" | hasil dari Documents/Downloads; folder sistem tidak terbaca |
| M10 | Alarm | **diperkirakan gagal sebagian** | timer 1 menit, minimize, tutup ke tray | notifikasi muncul; suara alarm WAV kemungkinan tidak |
| M11 | PhoneBridge Mac ↔ iPhone | BLOCKED | pairing QR, perintah suara dari iPhone | balasan terdengar di iPhone |
| M12 | Dokumen | BLOCKED | "buatkan PowerPoint tentang X" | file terbuka di Keynote/PowerPoint |
| M13 | Sleep/wake | BLOCKED | tidurkan Mac 5 menit dengan PhoneBridge aktif | ABUD pulih, HP tersambung lagi |
| M14 | Update data | BLOCKED | pasang DMG versi baru di atas lama | riwayat, memori, key tetap; izin TCC mungkin diminta ulang (ad-hoc sign) |
| M15 | Uninstall | BLOCKED | hapus app | data di `~/Library/Application Support/ABUD OS` tetap (sesuai desain) |
| M16 | Sumber daya | BLOCKED | Activity Monitor saat chat + suara | catat CPU, memori, memory pressure |
| M17 | Intel x64 | BLOCKED | ulangi M1–M5 di Mac Intel | sama |

## 3. Tes yang disarankan ditambah ke CI macOS (setelah ACC)
- Tes unit adapter macOS (pemetaan izin, path `/Applications`, `afplay` command builder).
- Smoke Electron di runner mac (tanpa TCC) untuk jalur yang tidak butuh izin: chat dengan provider mock, dokumen, inbox.
