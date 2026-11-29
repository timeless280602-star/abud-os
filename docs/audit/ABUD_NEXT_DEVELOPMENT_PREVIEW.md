# Paket Pengembangan Berikutnya — Preview

> **Status: USULAN. Tidak diimplementasikan sebelum ACC bara.**

## Nama paket
**ABUD CORE P0 — Fondasi Andal & Satu Kecerdasan di Windows + Mac**

## Mengapa paket ini (berdasarkan audit)
Audit menemukan bahwa kualitas kode sudah baik, tetapi ada empat hal yang bisa membuat ABUD tampak "rusak" di tangan bara sebelum fitur baru apa pun ditambahkan:
1. Suara Free Fish (`s2.1-pro-free`) gratis hanya sampai **30 Nov 2026** (H-1).
2. Membaca .docx gagal di instalasi baru karena bootstrap (H-2, direproduksi).
3. Tidak ada updater/backup (H-3): setiap rilis baru berisiko.
4. Di Mac, fitur inti (layar, jendela aktif, ketik, alarm bersuara) tertutup gerbang `win32` (10 fitur eksklusif Windows), padahal Mac kini platform utama setara.

Paket ini dipilih karena dampaknya tertinggi per usaha dan menjadi fondasi untuk paket sesudahnya (Workspace + Memory Core, lalu Guardian + Task Engine).

## Tujuan
- Tidak ada kegagalan diam-diam di suara dan dokumen.
- Update dan migrasi tidak pernah menghilangkan data.
- Kemampuan inti yang sama berjalan di Windows dan macOS lewat satu Platform Adapter Layer.

## Fitur
| # | Fitur | Windows | macOS |
|---|---|---|---|
| 1 | **Voice Status**: model suara aktif ditampilkan (Original · drama-3 / Free / Lokal), error Fish 402/404 jadi status yang jelas, default aman ke suara lokal setelah model gratis berakhir, tanpa fallback berbayar | ✔ | ✔ |
| 2 | **Document Health**: bootstrap memakai `requirements-documents.txt` (ekstra + pin), cek baca .docx/.pdf/.pptx/.xlsx setelah instal | ✔ | ✔ |
| 3 | **Safe Update**: backup berotasi data pengguna sebelum update/migrasi; updater dari GitHub Releases dengan SHA-256; rollback bila start pertama gagal | ✔ (NSIS) | ✔ (DMG/ZIP; tanpa notarisasi tetap butuh buka manual pertama kali) |
| 4 | **Platform Adapter Layer v1**: interface `screen`, `activeWindow`, `input.type`, `apps`, `sound`, `telemetry`, `permissions`; adapter Windows membungkus kode existing tanpa mengubah perilaku | ✔ | ✔ adapter baru |
| 5 | **macOS Permission Manager**: status nyata Accessibility, Screen Recording, Mikrofon, Automation; tombol buka pengaturan terkait; fitur lain tetap jalan bila ditolak | — | ✔ |
| 6 | **Alarm bersuara di Mac** (afplay) dan uji saat minimize/tray | ✔ (existing) | ✔ |
| 7 | **Smoke diperbarui**: `skills-smoke`, `smoke.mjs` lulus lagi | ✔ | ✔ |

## Modul yang akan diubah / ditambah
- Baru: `electron/platform/index.ts`, `platform/windows.ts`, `platform/macos.ts`, `platform/linux.ts`, `electron/updater.ts`, `electron/backup.ts`, `electron/voice-status.ts`.
- Ubah (minimal, tanpa ubah perilaku Windows): `electron/free-voice.ts`, `electron/skill-bootstrap.ts`, `electron/alarm-player.ts`, cek `process.platform` di `electron/main.ts` (diganti panggilan adapter), `src/App.tsx` (Settings → Suara, Settings → Izin), `package.json` (dependency `electron-updater` — **dependency baru, bagian dari ACC ini**), `.github/workflows/*` (unggah artefak rilis + checksum, tanpa publish otomatis).
- Tes baru: `tests/platform-*.test.ts`, `tests/updater.test.ts`, `tests/backup.test.ts`, `tests/voice-status.test.ts`.

## Gambaran UI
```
┌─ Settings · Suara ───────────────────────────────────────────┐
│ Model suara aktif:  ● Original · drama-3  (kredit akun Fish) │
│ Status terakhir:    ✓ 12:04  "Halo Bos"  (412 ms)            │
│ Jika Fish menolak:  [Suara lokal]  — tidak pernah model lain │
└──────────────────────────────────────────────────────────────┘
┌─ Settings · Izin (macOS) ────────────────────────────────────┐
│ Mikrofon          ✓ Diizinkan                                 │
│ Screen Recording  ✗ Belum   → dibutuhkan: analisis layar      │
│                               [Buka Pengaturan Sistem]        │
│ Accessibility     ✗ Belum   → dibutuhkan: ketik & klik        │
│ Automation        ? Ditanya saat pertama dipakai              │
└──────────────────────────────────────────────────────────────┘
┌─ Pembaruan ──────────────────────────────────────────────────┐
│ Versi 1.0.0-rc.1 → tersedia rc.2   SHA-256 ✓                  │
│ Backup data: 29 Nov 09:10 (3 tersimpan)   [Pasang] [Nanti]    │
└──────────────────────────────────────────────────────────────┘
```
Tema merah-hitam dan tata letak tanpa scroll halaman tetap dipertahankan.

## Diagram workflow
```mermaid
flowchart TD
  A[Fitur inti minta kemampuan] --> B{Platform Adapter}
  B -- win32 --> W[Adapter Windows\nkode existing]
  B -- darwin --> M{Izin macOS ada?}
  M -- ya --> MA[Adapter macOS]
  M -- tidak --> P[Permission Manager:\njelaskan + buka pengaturan]
  B -- lainnya --> U[unavailable + alasan]
  W & MA --> R[Hasil + verifikasi]
```
```mermaid
sequenceDiagram
  participant App
  participant Backup
  participant Updater
  App->>Updater: cek rilis (GitHub Releases)
  Updater->>Updater: unduh + verifikasi SHA-256
  Updater->>Backup: salin data pengguna (rotasi 3)
  Updater->>App: pasang, restart
  App->>App: start pertama gagal?
  App-->>Backup: ya → pulihkan data + versi lama
```

## Security considerations
- Updater hanya menerima artefak dari repo `timeless280602-star/abud-os` via HTTPS dengan checksum cocok; tanpa tanda tangan kode, checksum adalah batas minimum dan dinyatakan jelas di UI.
- Backup berisi data terenkripsi apa adanya (key tetap di safeStorage, tidak diekspor plaintext).
- Adapter macOS memakai API publik: `systemPreferences.getMediaAccessStatus`, `isTrustedAccessibilityClient(false)` (tidak memaksa prompt), `desktopCapturer`, `afplay`. Tidak ada upaya melewati TCC.
- Adapter Windows membungkus `windows.ps1` existing; tidak ada perintah baru dari teks model.
- Tidak ada layanan berbayar baru. Tidak ada publish rilis otomatis tanpa izin.

## Acceptance criteria
1. Profil suara yang dipilih sama dengan nilai `model` di request (tes unit + log); penolakan Fish muncul sebagai status, bukan beralih model.
2. Instalasi bersih (container baru) lulus `skills.test` tanpa pip manual.
3. Update simulasi: data (`abud-data.json`, memori, kunci, pairing) identik sebelum/sesudah; update gagal → pulih otomatis.
4. Semua 488 tes lama + smoke Windows-relevant tetap lulus; CI macOS lulus dengan tes adapter.
5. Di Mac: status izin tampil benar; screenshot, jendela aktif, ketik ke TextEdit, dan alarm bersuara bekerja setelah izin diberikan (diverifikasi oleh bara di tes akhir).
6. 12/12 smoke Electron PASS.

## Pengujian
- Otomatis: vitest (baru + lama), smoke xvfb, CI macOS arm64 + x64, CI Windows.
- Simulasi updater dengan direktori staging dan salinan data.
- Manual (masuk daftar tes akhir bara): Mac fisik (izin, ketik, alarm), Windows (update dari rc.1), Fish live.

## Risiko
- Regresi Windows saat memindah cek platform ke adapter → mitigasi: adapter Windows memanggil fungsi existing apa adanya; tes sebelum-sesudah.
- `isTrustedAccessibilityClient` dan Screen Recording di macOS bergantung pada tanda tangan app (ad-hoc) → izin bisa hilang setiap build baru tanpa Developer ID.
- Updater tanpa code signing tidak bisa memakai jalur Squirrel.Mac otomatis penuh; pada Mac mungkin hanya "unduh + buka DMG".

## Dependency
- Persetujuan menambah dependency `electron-updater` (MIT).
- Tidak butuh akun berbayar. Notarisasi tetap di luar paket ini (keputusan biaya bara).

## Perkiraan ukuran
L (Platform Adapter) + M (updater/backup) + S×3 (suara, dokumen, smoke).

## Paket sesudahnya (preview singkat, juga menunggu ACC)
- **Paket 2 — WORKSPACE + MEMORY CORE**: proyek, checkpoint, keputusan, next action; SQLite + FTS5; "Abud, lanjutkan proyek yang kemarin".
- **Paket 3 — GUARDIAN + TASK ENGINE**: level akses 0–4, approval center (desktop + iPhone), Shadow Run, Black Box, Plan→Execute→Verify→Recover.
