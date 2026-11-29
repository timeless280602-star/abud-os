# ABUD — Cross-Platform Audit (Windows · macOS Apple Silicon · macOS Intel)

Tanggal 29 Nov 2026 · commit `ceb91a1`. Windows dan macOS (ARM64 + x64) diperlakukan sebagai platform utama setara; iOS/Android/Web/VPS pendamping; Linux pengembangan lanjutan.

## 1. Ringkasan
- **Satu codebase** sudah ada (Electron + TypeScript + Python helper). Tidak ada proyek Windows/Mac terpisah. ✔
- **Build & tes unit lulus di ketiga target CI:** Windows (NSIS + portable) dan macOS arm64 (`macos-15`) + x64 (`macos-15-intel`), termasuk launch smoke 25 detik di Mac (run 46213749697, 46213746840).
- **Kemampuan inti tidak setara.** 40 pemeriksaan `process.platform` tersebar di modul fitur. 10 fitur hanya Windows; 4 partial; 107 fitur memiliki kode bersama yang secara teori berjalan di semua OS tetapi **belum diuji runtime di OS mana pun selain Linux**.
- **Tidak ada Platform Abstraction Layer formal.** Logika OS ada langsung di `main.ts`, `alarm-player.ts`, `local-voice.ts`, `desktop-tools.ts`, `connect/pc-control.ts`, `app-catalog.ts`, `local-runtime.ts`, `device-access.ts`.

| Parity | Jumlah |
|---|---|
| FULL PARITY (kode) · runtime NOT TESTED | 107 |
| PARTIAL PARITY | 4 |
| PLATFORM EXCLUSIVE (Windows) | 10 |
| PLATFORM EXCLUSIVE (macOS) | 2 (TTS `say`, DMG) |
| NOT IMPLEMENTED (di semua OS) | 23 |
| BLOCKED | 4 |

Detail per fitur: [ABUD_FEATURE_PARITY_MATRIX.csv](ABUD_FEATURE_PARITY_MATRIX.csv).

## 2. Inventaris ketergantungan OS
| Jenis | Lokasi | Keterangan | Dampak di macOS |
|---|---|---|---|
| PowerShell helper | `electron/windows.ps1` (UIA, SendInput, network, meeting-join, discord-window, context-foreground, agent-*) | dipanggil `desktop-tools.ts` | tidak ada padanan → fitur ditolak |
| PowerShell TTS | `electron/local-tts.ps1` | SAPI | mac memakai `say` (`local-voice.ts:66`) |
| PowerShell alarm | `electron/alarm-player.ts:19` (`%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`) | SoundPlayer WAV | mac → `fallback()` tanpa WAV |
| PowerShell media keys | `connect/pc-control.ts` (`WScript.Shell.SendKeys`) | volume/mute/play | mac: `osascript` (tanpa play_pause) |
| CMD/rundll32 | `pc-control.ts` lock | `LockWorkStation` | mac: `pmset displaysleepnow` |
| Windows UI Automation | `windows.ps1` (`UIAutomationClient`) | inspect/klik | butuh AXUIElement |
| Win32 SendInput/SetForegroundWindow | `windows.ps1` `AbudInput` | ketik | butuh CGEvent + Accessibility |
| Path Windows hardcoded | `alarm-player.ts:19`, `desktop-tools.ts:64`, `main.ts:1225,1265`, `application-integration.ts:23-24`, `device-access.ts:36`, `local-runtime.ts:10-14` | memakai env `SystemRoot/ProgramFiles/LOCALAPPDATA` dengan default `C:\Windows` | tidak dipakai di mac (dijaga), tetapi tersebar |
| winget | `local-runtime.ts`, `main.ts:143-190` | instal Ollama | mac: tidak ada jalur instal otomatis (unduh manual / Homebrew) |
| nvidia-smi | `main.ts:1265`, `resource.ts` | GPU/VRAM | mac: tidak ada GPU/unified memory |
| Start Menu `.lnk` | `app-catalog.ts` | daftar aplikasi | mac: `/Applications`, `/System/Applications`, `~/Applications` ✔ |
| WASAPI loopback (Chromium `audio: "loopback"`) | `main.ts:3280-3285` | audio sistem meeting | mac ditolak; butuh ScreenCaptureKit audio |
| Drive letters | `main.ts:455` | indeks akses penuh | mac: `/Volumes/*` ✔ |
| Credential store | `safeStorage` | DPAPI / Keychain | ✔ setara |
| CUDA | `python/meeting_stt.py`, `main.ts:1612` | faster-whisper CUDA → CPU | mac CPU saja; tidak memakai Metal |
| Registry | tidak ditemukan | — | — |
| Native Node module | tidak ada di runtime app (hanya rollup/extract-zip di dev) | — | ARM64 aman ✔ |
| Python wheels | faster-whisper (ctranslate2), openwakeword (onnxruntime), sounddevice | perlu wheel arm64 | belum diuji di Mac |
| Shortcut | `CommandOrControl+Shift+Space`, `CommandOrControl+Shift+F12` | Electron memetakan Ctrl↔Cmd | ✔ |
| Installer | NSIS/portable; DMG | `package.json` build | ✔ keduanya, tanpa signing/notarisasi |

## 3. Status per area (ringkas)
| Area | Windows | macOS arm64 | macOS x64 |
|---|---|---|---|
| Chat, router, agent tool-calling, memori, dokumen, riset, antrean tugas, PhoneBridge | kode bersama, NOT TESTED runtime | sama | sama |
| Ollama lokal | VERIFIED di PC bara | NOT TESTED (path Ollama.app/Homebrew ada) | NOT TESTED |
| Suara mic/STT/TTS Fish | NOT TESTED fisik | NOT TESTED; izin mic dideklarasikan (`NSMicrophoneUsageDescription`, entitlement `audio-input`) | sama |
| TTS lokal | SAPI | `say` (voice id_ID perempuan) | sama |
| Screenshot | IMPLEMENTED | IMPLEMENTED, butuh Screen Recording | sama |
| Analisis layar, konteks jendela, ketik, klik UIA, integrasi aplikasi, diagnosis jaringan | IMPLEMENTED | **NOT IMPLEMENTED** | **NOT IMPLEMENTED** |
| Meeting audio sistem | PREVIEW | **NOT IMPLEMENTED** | **NOT IMPLEMENTED** |
| Alarm bersuara | IMPLEMENTED | PARTIAL (fallback) | PARTIAL |
| Monitor GPU | nvidia-smi | tidak ada | tidak ada |
| Kontrol PC dari HP | lock, volume, mute, play/pause | lock, volume, mute | sama |
| Installer | NSIS + portable CI ✔ | DMG CI ✔ + launch smoke | DMG CI ✔ + launch smoke |

## 4. Rekomendasi
1. Platform Abstraction Layer (lihat [ABUD_PLATFORM_ADAPTER_ARCHITECTURE.md](ABUD_PLATFORM_ADAPTER_ARCHITECTURE.md)); pindahkan 40 cek `process.platform` ke adapter tanpa mengubah perilaku Windows.
2. Adapter macOS prioritas: izin, screenshot + analisis layar, jendela aktif, ketik, alarm, telemetry, audio sistem.
3. Manifest skill dengan `os`, `arch`, `minOs`, `permissions`, `healthCheck` (lihat [ABUD_CROSS_PLATFORM_ROADMAP.md](ABUD_CROSS_PLATFORM_ROADMAP.md)).
4. Tes runtime per OS masuk daftar tes akhir bara ([ABUD_MACOS_TEST_REPORT.md](ABUD_MACOS_TEST_REPORT.md)).
