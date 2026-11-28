# Cross-Platform Status

| Target | Build | Uji jalan | Catatan |
|---|---|---|---|
| Linux x64 (dir) | Dibangun | Smoke 25 detik OK di Xvfb | Bukan target rilis utama |
| Windows x64 Portable (`ABUD-OS-Portable-x64.exe`) | **Dibangun** di sandbox (electron-builder) | Belum diuji di Windows | Unsigned |
| Windows x64 Setup (`ABUD-OS-Setup-x64.exe`) | **Diblokir di sandbox**: electron-builder perlu menjalankan uninstaller NSIS lewat wine, dan wine crash (`free(): invalid pointer`) di VM ini | — | Workflow `windows.yml` membangunnya di runner Windows |
| macOS Intel (`ABUD-OS-macOS-Intel-x64.dmg`) | **Diblokir**: tidak ada Mac | — | Workflow `macos.yml` (runner macos-15-intel, native x64) |
| macOS Apple Silicon (`ABUD-OS-macOS-AppleSilicon-arm64.dmg`) | **Diblokir**: tidak ada Mac | — | Workflow `macos.yml` (runner macos-15, native arm64, ad-hoc sign agar bisa launch) |

Perbaikan macOS yang sudah masuk kode: entitlements (`build/entitlements.mac.plist`) dengan `device.audio-input`, hardened runtime, string izin mikrofon/Apple Events/kamera/screen capture dwibahasa, voice `say` memilih voice `id_ID` (fallback voice default bila tidak terpasang), nama artifact sesuai direktif (`scripts/rename-installers.mjs`). Workflow tidak di-push (butuh izin bara).
