# Migration Guide (1.0.0-rc.1 → build final)

- Pengaturan, memori, skill, dan folder yang diizinkan dipakai ulang tanpa perubahan format.
- Preferensi baru dengan default aman: `visualMode` = core, `visualQuality` = auto, `animationIntensity` = 0.7, `diagnosticMode` = false. Schema zod mengisi default bila tidak ada.
- Voice default tetap Drama 3; Groq tetap free tier; tidak ada auto top-up.
- Nama file installer berubah ke `ABUD-OS-Setup-x64.exe` / `ABUD-OS-Portable-x64.exe` / `ABUD-OS-macOS-*.dmg` (tanpa nomor versi).
- ABUD Updater: paket update di `UPDATES/` berisi source tanpa node_modules/kredensial.
