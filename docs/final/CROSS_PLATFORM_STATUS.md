# Cross-Platform Status

Per 2026-11-28, build CI dari commit 86bb18c. SHA256 artifact diverifikasi terhadap file SHA256SUMS buatan CI.

| Target | Build | Uji jalan | Catatan |
|---|---|---|---|
| Linux x64 (dir) | Dibangun di sandbox | Smoke 25 detik OK di Xvfb | Bukan target rilis utama |
| Windows x64 Portable (`ABUD-OS-Portable-x64.exe`) | **Dibangun di CI** (runner Windows, run 46162814059) | Build portable sebelumnya berjalan di PC bara (quick-start-test 11/11); build CI ini belum dijalankan di PC nyata | Unsigned |
| Windows x64 Setup (`ABUD-OS-Setup-x64.exe`) | **Dibangun di CI** (NSIS, run 46162814059) | Belum diuji pemasangan/uninstall di PC nyata | Unsigned |
| macOS Intel (`ABUD-OS-macOS-Intel-x64.dmg`) | **Dibangun di CI** (run 46162817328) | Native launch smoke test lulus di runner; belum diuji manusia di Mac | Ad-hoc signed, tanpa notarisasi |
| macOS Apple Silicon (`ABUD-OS-macOS-AppleSilicon-arm64.dmg`) | **Dibangun di CI** (run 46162817328) | Native launch smoke test lulus di runner; belum diuji manusia di Mac | Ad-hoc signed, tanpa notarisasi |

Perbaikan macOS di kode: entitlements (`build/entitlements.mac.plist`) dengan `device.audio-input`, hardened runtime, string izin dwibahasa, voice `say` memilih `id_ID`, nama artifact sesuai direktif (`scripts/rename-installers.mjs`).

## Fitur RC6–RC19 per platform (per 2026-11-29)

"Teruji otomatis" = unit test dan smoke Electron di Linux/X11 dengan model tiruan, kecuali disebut lain. "Belum di perangkat nyata" berarti belum dijalankan bara di PC Windows atau MacBook Air 2015.

| Fitur | Windows | macOS 12 (Intel, MacBook Air 2015) | macOS 13+ | Bukti |
|---|---|---|---|---|
| Persetujuan Guardian dari HP (RC6) | Ya | Ya | Ya | `test:connect`; belum di HP nyata |
| Kesehatan skill / manifest v2 (RC7) | Ya | Ya | Ya | `test:skill-health` |
| OCR layar + penyamaran (RC8) | Windows.Media.Ocr | Vision (10.15+) | Vision | `ocr.yml` di runner Windows dan macOS 15 asli; macOS 12 belum |
| Audio sistem Meeting Observer (RC9) | Ya (loopback) | **Tidak ada** API sistem: mikrofon atau BlackHole | ScreenCaptureKit, butuh izin Perekaman Layar | Belum di Mac nyata |
| Approval Center di PC (RC10) | Ya | Ya | Ya | `test:cloud-agent` |
| Mode mini (RC11) | Di atas tray | Di bawah ikon menu bar | Sama | `test:mini` (X11); posisi tray nyata belum dicek |
| Avatar mengikuti kejadian (RC12) | Ya | Ya (tier grafis menyesuaikan) | Ya | `core3d.test.ts`, `test:cloud-agent` |
| Uji ketahanan (soak) | — | — | — | `test:soak` di Linux/X11 saja |
| Command Replay (RC14) | Ya | Ya | Ya | `command-replay.test.ts`, `test:cloud-agent` |
| SENTINEL pantau situs/server (RC15) | Ya | Ya | Ya | `sentinel.test.ts`, `test:sentinel` (server lokal); notifikasi OS belum dicek di perangkat |
| PULSE angka langsung (RC16) | Ya | Ya (poll 2 dtk hanya saat Mission Control terbuka) | Ya | `pulse.test.ts`, `test:cloud-agent` |
| FORGE buat skill (RC17) | Ya, dan bisa dipakai dengan Ollama | Bisa dibuat; **memakai** skill butuh AI lokal (tidak ada Ollama di Mac 2015) | Ya dengan Ollama | `forge.test.ts`, `test:cloud-agent` |
| Mode Hantu (RC18) | Ya, chat jalan dengan Ollama | Aktif, tetapi chat AI tidak bisa menjawab tanpa Ollama; perintah lokal jalan | Ya dengan Ollama | `ghost.test.ts`, `test:cloud-agent` |
| Mode situasi rapat/fokus/game (RC19) | Ya | Ya | Ya | `context-mode.test.ts`, `test:cloud-agent` |

## Paket Mac RC22 (per 2026-12-02)

| Fitur | Windows | macOS 12 (Intel, MacBook Air 2015) | macOS 13+ | Bukti |
|---|---|---|---|---|
| Diagnosis jaringan | windows.ps1 | /sbin/route + /sbin/ping + DNS | Sama | `mac-parity.test.ts`, ping/DNS asli di runner macOS (`ocr.yml`) |
| Integrasi aplikasi (/apps) | Lokasi instalasi standar | .app di /Applications, ~/Applications, /System/Applications | Sama | `mac-parity.test.ts`, pencarian asli di runner macOS |
| Kontrol jendela (daftar, fokus, baca tombol, tekan) | UI Automation | Accessibility (System Events, AXPress); butuh izin Accessibility | Sama | `mac-parity.test.ts`; di runner hanya jalur tanpa izin |
| Analisis layar | Ollama vision; tanpa model: OCR + teks tersamar ke cloud | OCR Vision + teks tersamar ke 9Router/Groq | Sama | `visual-intelligence-test.cjs` |
| Audio sistem rapat | Ya | Tidak ada API (pakai BlackHole) | ScreenCaptureKit | tetap |
| Telemetri GPU | nvidia-smi | Belum | Belum | tetap |
