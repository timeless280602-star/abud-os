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
