# ABUD — Cross-Platform Roadmap

Target: **ONE INTELLIGENCE. EVERY PLATFORM.** Windows dan macOS setara; setiap fitur baru dirancang dengan adapter kedua OS sejak awal. Tidak ada rewrite; kode Windows yang berfungsi dipertahankan.

| Fase | Isi | Windows | macOS | Dependency | Kompl. | Acceptance |
|---|---|---|---|---|---|---|
| X0 | **Platform Adapter Layer v1** (interface + adapter Windows membungkus kode existing) | refactor tanpa ubah perilaku | adapter kosong melaporkan `unsupported` + alasan | — | M | 488 tes + smoke Windows tetap lulus |
| X1 | **macOS dasar**: Permission Manager, screenshot+analisis layar, jendela aktif, alarm `afplay`, telemetry (RAM, memory pressure, baterai) | — | baru | X0 | M | M2, M5, M10 lulus di Mac bara |
| X2 | **macOS kontrol**: helper Swift (AX inspect/press, CGEvent type), `Verified` setelah aksi | — | baru | X1, izin Accessibility | L | M7 lulus; tidak mengetik bila fokus berpindah |
| X3 | **Audio sistem meeting macOS** (ScreenCaptureKit 13+ / process tap 14.2+) | existing loopback | baru | X2 helper | L | rekaman suara lawan bicara di Zoom/Meet |
| X4 | **Hardware capability detection + CORTEX** (CUDA/Metal/CPU, unified memory) | perluas | baru | X1 | M | rekomendasi model sesuai mesin; nilai tak tersedia = unavailable |
| X5 | **STT/TTS lokal per OS**: whisper.cpp Metal / mlx-whisper (mac), faster-whisper CUDA (win); TTS pria lokal (Kokoro/Piper, cek lisensi) | perluas | baru | X4 | M | latensi terukur di kedua OS |
| X6 | **Skill manifest v2** (os, arch, minOs, permissions, install, healthCheck, uninstall, fallback); registry menyembunyikan skill tidak kompatibel | ✔ | ✔ | X0 | M | Playwright/Docs/Upscayl/Buzz punya metadata; skill tidak kompatibel tidak tampil tersedia |
| X7 | **Updater + backup lintas OS** (NSIS & ZIP mac), ekspor/impor konfigurasi tanpa credential plaintext | ✔ | ✔ | — | M | data utuh setelah update di kedua OS |
| X8 | **Native experience mac**: menu bar mode, launch at login, mini/floating, Spaces, sleep/wake recovery; Windows: mini mode, tray | ✔ | ✔ | X1 | M | — |
| X9 | **Apple ecosystem** (API publik saja): Calendar/Reminders via EventKit (helper), Shortcuts (`shortcuts run`), Notes/Mail/Music via AppleScript dengan izin Automation; HomeKit **tidak** tersedia untuk app non-sandbox tanpa entitlement khusus → lewat Home Assistant | — | baru | X2 | L | setiap integrasi menyatakan batas API |
| X10 | **NEXUS multi-komputer**: pilih perangkat eksekusi (OS, hardware, app terpasang, beban, kebijakan), handoff PC ↔ MacBook | ✔ | ✔ | X4, relay VPS (C-03) | XL | tugas dipindah tanpa kehilangan konteks |
| X11 | Windows ARM64, signing, notarisasi | opsional | keputusan biaya bara | — | M | — |
| X12 | Linux adapter (lanjutan) | — | — | X0 | M | — |

Urutan yang direkomendasikan bersama roadmap utama: **X0 + X1 + X7 = isi utama paket "ABUD CORE P0"** (lihat [ABUD_NEXT_DEVELOPMENT_PREVIEW.md](ABUD_NEXT_DEVELOPMENT_PREVIEW.md)), lalu X2/X4, lalu X3/X5/X6.

## Batasan OS yang membuat implementasi tidak identik
- macOS mewajibkan izin TCC per kemampuan dan per aplikasi (Automation); Windows tidak untuk UIA/SendInput. Paritas = fungsi setara, bukan alur izin identik.
- Audio sistem: Windows via WASAPI loopback di Chromium; macOS butuh ScreenCaptureKit/process tap dan izin "System Audio Recording".
- GPU: NVIDIA VRAM terpisah vs unified memory Apple → metrik berbeda (VRAM vs memory pressure).
- Tanpa Developer ID, izin TCC tidak stabil antar update di macOS.
