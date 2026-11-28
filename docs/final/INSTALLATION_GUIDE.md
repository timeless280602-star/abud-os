# Installation Guide

## Windows
- **Portable**: jalankan `ABUD-OS-Portable-x64.exe` langsung (tanpa instalasi). Data tetap di profil pengguna.
- **Setup**: `ABUD-OS-Setup-x64.exe` (dibangun lewat CI Windows) — pilih folder, shortcut desktop dibuat.
- Belum ditandatangani: SmartScreen → "More info" → "Run anyway". Cek SHA256 dengan `Get-FileHash` terhadap `SHA256SUMS.txt`.

## macOS
- Intel: `ABUD-OS-macOS-Intel-x64.dmg`; Apple Silicon: `ABUD-OS-macOS-AppleSilicon-arm64.dmg` (dari CI).
- Build tanpa Developer ID: klik kanan → Open, atau `xattr -dr com.apple.quarantine "/Applications/ABUD OS.app"`.
- Saat pertama memakai suara, izinkan Mikrofon. Untuk suara Indonesia: System Settings → Accessibility → Spoken Content → System Voice → Manage Voices → Indonesian (Damayanti).

## Setelah instalasi
1. Settings → AI: pastikan Ollama berjalan (`ollama serve`) dan ada model; Groq free opsional.
2. Settings → Integrations: hubungkan Google (OAuth lokal).
3. Settings → Tampilan: pilih Core/Avatar dan kualitas (Auto disarankan).
