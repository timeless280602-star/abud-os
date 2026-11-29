# ABUD — macOS Compatibility Report

Tanggal 29 Nov 2026 · commit `ceb91a1` · **tanpa hardware Mac**: semua status runtime macOS di bawah adalah hasil analisis statis + CI GitHub, bukan pengujian di Mac bara.

## 1. Yang terbukti
| Item | Bukti |
|---|---|
| `npm ci`, `npm test` (vitest), `test:workspace-context`, `npm run build` di macOS arm64 dan x64 | CI "Build macOS candidates" #7, run 46213749697, commit ceb91a1, status success |
| DMG arm64 (`macos-15`) dan x64 (`macos-15-intel`) dibuat | artefak CI + `INSTALLERS/MACOS/*.dmg` (build sebelumnya) |
| Ad-hoc codesign `--options runtime` dengan entitlement, `codesign --verify --deep --strict` lulus, entitlement `audio-input` ada | langkah workflow |
| App biner native (`file` menunjukkan arsitektur) dan berjalan 25 detik tanpa crash | langkah "Native launch smoke test" |

## 2. Konfigurasi app
- `minimumSystemVersion: 11.0`, `hardenedRuntime: true`, `gatekeeperAssess: false`, kategori Productivity.
- Info.plist: `NSMicrophoneUsageDescription`, `NSAppleEventsUsageDescription`, `NSCameraUsageDescription`, `NSScreenCaptureUsageDescription` (bilingual ID/EN). ✔
- Entitlements: `allow-jit`, `allow-unsigned-executable-memory`, `disable-library-validation`, `device.audio-input`, `device.camera`, `automation.apple-events`, `network.client`. Dua yang pertama-kedua setelah JIT sebaiknya diuji untuk dihapus (lihat SECURITY M-2).
- Tanpa Developer ID dan notarisasi → Gatekeeper memblokir pembukaan pertama; pengguna harus klik kanan → Buka, atau `xattr`. Izin TCC (Screen Recording, Accessibility) terikat ke identitas tanda tangan; dengan ad-hoc sign, **izin bisa diminta ulang setiap versi baru**.

## 3. Fitur di macOS (analisis kode)
| Fitur | macOS arm64 | macOS x64 | Alasan |
|---|---|---|---|
| UI, tema, 3D core, avatar | IMPLEMENTED · NOT TESTED | sama | WebGL Chromium; FPS belum diukur |
| Chat Groq / Ollama / Jan | IMPLEMENTED · NOT TESTED | sama | `ollamaPaths` darwin: `/Applications/Ollama.app/...`, `/opt/homebrew/bin/ollama`, `/usr/local/bin/ollama` |
| Instal Ollama otomatis | NOT IMPLEMENTED | sama | hanya winget di Windows |
| Suara mic + STT | IMPLEMENTED · NOT TESTED | sama | getUserMedia + izin mikrofon |
| STT lokal faster-whisper | NOT TESTED | NOT TESTED | CPU; tidak memakai Metal/ANE |
| TTS Fish | IMPLEMENTED · NOT TESTED | sama | HTTP |
| TTS lokal | `say` (voice id_ID Damayanti perempuan) | sama | persona pria tidak cocok |
| Wake word | BLOCKED | BLOCKED | butuh model + wheel onnxruntime/sounddevice |
| Screenshot | IMPLEMENTED · butuh Screen Recording | sama | `desktopCapturer` |
| Analisis layar /vision, pertanyaan layar | NOT IMPLEMENTED | sama | gerbang `win32` di `main.ts:1724` |
| Konteks jendela aktif | NOT IMPLEMENTED | sama | `windows.ps1` |
| Ketik / klik / fokus jendela | NOT IMPLEMENTED | sama | `windows.ps1` UIA/SendInput |
| Buka aplikasi | IMPLEMENTED · NOT TESTED | sama | `.app` dari `/Applications` dll. |
| Akses penuh file | IMPLEMENTED · NOT TESTED | sama | `/Volumes/*`; mungkin butuh izin Files & Folders per lokasi (Desktop/Documents/Downloads) |
| Alarm bersuara | PARTIAL | PARTIAL | `alarm-player.ts:15` fallback |
| Notifikasi | IMPLEMENTED · NOT TESTED | sama | Electron Notification (izin notifikasi) |
| Tray | IMPLEMENTED (ikon PNG di menu bar) | sama | bukan "menu bar assistant" penuh |
| Meeting audio sistem | NOT IMPLEMENTED | sama | `main.ts:3280` menolak non-win32 |
| Notulen dari rekaman | NOT TESTED | NOT TESTED | Python CPU |
| Kontrol dari HP | lock (pmset), volume, mute | sama | tanpa play/pause |
| Monitor GPU/VRAM | NOT IMPLEMENTED | sama | nvidia-smi saja |
| Integrasi aplikasi (Discord/OBS/Spotify) | NOT IMPLEMENTED | sama | path Windows |
| Google Workspace | BLOCKED | BLOCKED | login bara |

## 4. Kesimpulan
DMG macOS **dapat dibangun dan diluncurkan**, tetapi pengalaman macOS saat ini terutama chat, suara, dokumen, riset, memori, PhoneBridge, dan buka aplikasi/file. Kontrol komputer, pemahaman layar, meeting, dan alarm bersuara belum setara Windows. Jangan menganggap fitur Windows otomatis berjalan di Mac.
