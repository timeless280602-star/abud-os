# ABUD — Master Progress Checklist

Tanggal 29 Nov 2026 · commit `ceb91a1`. Dibuat otomatis dari data yang sama dengan [ABUD_FEATURE_MATRIX.csv](ABUD_FEATURE_MATRIX.csv).

Legenda: ✅ Verified (runtime Electron/PC) · 🟢 Implemented · 🟡 Partial · 🔵 Experimental · 🟠 Not Integrated · 🔴 Broken · ⚪ Missing · ⛔ Blocked · ⚫ Deprecated

**Metode persentase:** *Selesai* = (✅ + 🟢 + ½·🟡) ÷ fitur dinilai. *Terverifikasi* = ✅ ÷ fitur dinilai. Fitur ⚫ tidak dihitung.

## Ringkasan per kategori

| Kategori | Fitur | ✅ | 🟢 | 🟡 | ⛔ | ⚪ | Selesai | Terverifikasi |
|---|---|---|---|---|---|---|---|---|
| Core AI | 23 | 4 | 16 | 3 | 0 | 0 | 93% | 17% |
| Voice | 24 | 3 | 15 | 2 | 1 | 3 | 79% | 12% |
| Vision | 8 | 0 | 3 | 3 | 0 | 2 | 56% | 0% |
| Computer & Browser | 16 | 2 | 6 | 5 | 0 | 3 | 66% | 12% |
| Memory | 12 | 1 | 6 | 2 | 0 | 3 | 67% | 8% |
| Multi-Agent & Autonomous | 9 | 1 | 6 | 1 | 0 | 1 | 83% | 11% |
| Proactive | 7 | 1 | 3 | 2 | 0 | 1 | 71% | 14% |
| Productivity & Research | 14 | 6 | 5 | 1 | 1 | 1 | 82% | 43% |
| Cross-Device | 7 | 3 | 1 | 1 | 1 | 1 | 64% | 43% |
| Skills & Integrations | 7 | 0 | 3 | 1 | 1 | 2 | 50% | 0% |
| Security & Privacy | 9 | 0 | 6 | 3 | 0 | 0 | 83% | 0% |
| Performance & Stability | 7 | 0 | 4 | 1 | 0 | 2 | 64% | 0% |
| UI/UX | 6 | 1 | 2 | 0 | 0 | 3 | 50% | 17% |
| **Total** | **149** | **22** | **76** | **25** | **4** | **22** | **74.2%** | **14.8%** |

## Sudah dikerjakan / belum / akan dikerjakan

- **Sudah dikerjakan (✅ + 🟢):** 98 fitur.
- **Belum selesai (🟡 + ⛔):** 29 fitur.
- **Belum ada (⚪):** 22 fitur.
- **Akan dikerjakan berikutnya (usulan, menunggu ACC):** paket *ABUD CORE P0* — lihat [ABUD_NEXT_DEVELOPMENT_PREVIEW.md](ABUD_NEXT_DEVELOPMENT_PREVIEW.md).


## Voice

- ✅ `VOI-01` Push-to-talk / tombol bicara — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- ✅ `VOI-02` Hands-free / percakapan berkelanjutan (re-listen otomatis) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `VOI-03` Voice Activity Detection (energi + silenceMs) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟡 `VOI-04` Barge-in / interupsi suara — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `VOI-05` Intent suara stop/pause/lanjut/ulang/batal — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `VOI-06` Echo guard transkrip (bukan AEC akustik) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `VOI-07` Noise suppression / AEC / AGC (WebRTC getUserMedia) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `VOI-08` Pemilihan mikrofon & output — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `VOI-09` Pemulihan media/GPU (media-recovery) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⛔ `VOI-10` Wake word (openWakeWord, model dari pengguna) — Win: BLOCKED (butuh model .onnx + mic) · Mac: BLOCKED (sounddevice/onnx arm64 belum diuji) (P1)
- ✅ `VOI-11` Wake greeting / sapaan startup — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `VOI-12` STT cloud Groq Whisper (opt-in Free tier) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `VOI-13` STT lokal faster-whisper — Win: IMPLEMENTED · CUDA→CPU fallback (PC) · Mac: NOT TESTED (P1)
- ⚪ `VOI-14` Streaming speech recognition — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P1)
- 🟢 `VOI-15` TTS Fish Audio profil Original = drama-3 — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `VOI-16` TTS Fish profil Free = s2.1-pro-free — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- ⚪ `VOI-17` Streaming TTS — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P1)
- 🟢 `VOI-18` TTS lokal Windows (SAPI via local-tts.ps1) — Win: IMPLEMENTED · NOT TESTED · Mac: UNSUPPORTED (pakai 'say') (P2)
- 🟢 `VOI-19` TTS lokal macOS ('say') — Win: UNSUPPORTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `VOI-20` Tanpa fallback diam-diam ke engine berbayar — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `VOI-21` Multibahasa STT (auto/id/en/ar) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- ⚪ `VOI-22` Speaker recognition / verification — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P3)
- 🟢 `VOI-23` Latency panel suara — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟡 `VOI-24` Subtitle / transkrip real-time — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)

## Core AI

- 🟢 `CAI-01` Agent tool-calling (~30 tool, skema JSON) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `CAI-02` Guard replay side-effect per giliran — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟡 `CAI-03` Router perintah berbasis aturan (regex) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `CAI-04` Intent semantik follow-up (bobot cue) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `CAI-05` Semantic intent via Groq (opt-in) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `CAI-06` Provider Groq chat (Free tier opt-in) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `CAI-07` Pemulihan Groq HTTP 429 (retry-after → cooldown → lokal) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- ✅ `CAI-08` Ollama lokal + pesan error spesifik — Win: VERIFIED (PC bara: Ollama 0.40.19 + qwen3:4b) · Mac: NOT TESTED (P0)
- 🟢 `CAI-09` Mode tanpa AI deterministik saat Ollama tidak ada — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `CAI-10` Jan lokal (port 1337) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟡 `CAI-11` Gemini (endpoint OpenAI-compatible) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `CAI-12` Model router per kompleksitas + privasi — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `CAI-13` Pemilihan model sesuai RAM/GPU — Win: IMPLEMENTED (NVIDIA via nvidia-smi) · Mac: PARTIAL (tanpa deteksi GPU/unified memory) (P1)
- ✅ `CAI-14` Adaptive thinking depth (F01) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ✅ `CAI-15` Self-check / koreksi diri (F02) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ✅ `CAI-16` Dewan ahli /council (F04) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `CAI-17` Emotion & humour awareness — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `CAI-18` Persona ABUD konsisten — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `CAI-19` Streaming respons chat — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `CAI-20` Batas harian Groq + laporan pemakaian token (F25) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `CAI-21` Kompresi konteks / loop guard — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `CAI-22` Prompt injection guard (konten eksternal) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟡 `CAI-23` Mode Fast/Original/Deep/Local/Gaming/Meeting/Autonomous — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)

## Memory

- ✅ `MEM-01` Riwayat percakapan persisten (abud-data.json) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `MEM-02` Memori preferensi /memory (terenkripsi safeStorage) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `MEM-03` Recall semantik (embedding Ollama, opt-in) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `MEM-04` Ranking relevansi memori — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟡 `MEM-05` Knowledge graph (leksikal, catatan) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `MEM-06` Memori server MCP (@modelcontextprotocol/server-memory) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `MEM-07` Hapus / lupakan memori — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⚪ `MEM-08` Ekspor/impor/backup memori — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P1)
- ⚪ `MEM-09` Konsolidasi / ringkasan memori otomatis — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- ⚪ `MEM-10` Workspace proyek + checkpoint ('lanjutkan proyek kemarin') — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P1)
- 🟡 `MEM-11` Memori lintas perangkat (sinkron HP) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `MEM-12` Context hub + provenance — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)

## Vision

- 🟢 `VIS-01` Screenshot asli (desktopCapturer) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · butuh izin Screen Recording (P0)
- 🟡 `VIS-02` Analisis layar /vision (describe/read/error) — Win: IMPLEMENTED · NOT TESTED · Mac: NOT IMPLEMENTED (dijaga process.platform!=='win32') (P1)
- 🟢 `VIS-03` Pertanyaan layar natural (local vision qwen2.5vl) — Win: VERIFIED model terpasang (PC bara) · Mac: NOT IMPLEMENTED (P1)
- ⚪ `VIS-04` OCR khusus — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- 🟢 `VIS-05` Viewer screenshot zoom/pan — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟡 `VIS-06` Deteksi jendela aktif / konteks aplikasi — Win: IMPLEMENTED · NOT TESTED · Mac: NOT IMPLEMENTED (P1)
- ⚪ `VIS-07` Kamera / video understanding — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P3)
- 🟡 `VIS-08` Privacy masking / eksklusi aplikasi sensitif — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)

## Computer & Browser

- 🟡 `CMP-01` Ketik teks ke jendela (SendInput, cek fokus) — Win: IMPLEMENTED · NOT TESTED · Mac: NOT IMPLEMENTED (P1)
- 🟡 `CMP-02` Daftar/fokus/inspect/klik tombol via UI Automation — Win: IMPLEMENTED · NOT TESTED · Mac: NOT IMPLEMENTED (P1)
- ⚪ `CMP-03` Gerak/klik mouse berbasis koordinat — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- ✅ `CMP-04` Buka aplikasi terpasang (Start Menu .lnk / Applications .app) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- ⚪ `CMP-05` Tutup aplikasi / kelola proses — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- ✅ `CMP-06` Akses penuh file (izin satu kali, kunci folder sistem) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟡 `CMP-07` Volume/kunci/media dari HP (pc-control) — Win: IMPLEMENTED · NOT TESTED · Mac: PARTIAL (tanpa play_pause) (P2)
- 🟢 `CMP-08` Emergency stop (Ctrl+Shift+F12) + safety lock — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED (Cmd+Shift+F12) (P0)
- 🟢 `CMP-09` Undo operasi sesi — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⚪ `CMP-10` Eksekusi PowerShell/terminal bebas — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P3)
- 🟢 `CMP-11` Browser agent Playwright MCP — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `CMP-12` Riset web /browse (≤5 sumber, reader artikel) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `CMP-13` Web search DuckDuckGo / Tavily — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟡 `CMP-14` Integrasi aplikasi (Discord/OBS/Spotify/Chrome) — Win: IMPLEMENTED · NOT TESTED · Mac: NOT IMPLEMENTED (P2)
- 🟡 `CMP-15` Diagnosis jaringan — Win: IMPLEMENTED · NOT TESTED · Mac: NOT IMPLEMENTED (P3)
- 🟢 `CMP-16` Verifikasi hasil aksi (tidak klaim sukses tanpa bukti) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)

## Multi-Agent & Autonomous

- 🟢 `AGT-01` Orchestrator + ledger langkah — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `AGT-02` Agent team /team (penyusun + peninjau) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟡 `AGT-03` Profil agent spesialis — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `AGT-04` Antrean tugas persisten (pause/resume/cancel/prioritas) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `AGT-05` Workflow eksplisit (/workflow, maks 6 langkah) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⚪ `AGT-06` Perencanaan otomatis + replan + verifikasi tujuan — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P1)
- 🟢 `AGT-07` Mission Control (F16) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `AGT-08` Agent Center UI (ledger + hub) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- ✅ `AGT-09` Handoff sesi PC↔HP (F19) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)

## Proactive

- 🟢 `PRO-01` Reminder/timer/alarm persisten setelah restart — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟡 `PRO-02` Alarm bersuara (WAV via PowerShell SoundPlayer) — Win: IMPLEMENTED · NOT TESTED · Mac: PARTIAL (fallback, kemungkinan shell.beep) (P0)
- 🟢 `PRO-03` Notifikasi desktop + quiet hours — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `PRO-04` Briefing harian (/proactive daily) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ✅ `PRO-05` Monitor folder / event (F18) + Inbox (F15) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⚪ `PRO-06` Monitor website / server / VPS — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- 🟡 `PRO-07` Heartbeat / pemantauan kesehatan layanan — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)

## Productivity & Research

- ✅ `PRD-01` Buat dokumen DOCX/PDF/XLSX/PPTX/MD nyata — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- ✅ `PRD-02` Baca dokumen (MarkItDown) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- ✅ `PRD-03` Analisis data CSV/XLSX + pertanyaan lanjutan — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ✅ `PRD-04` PPT dari artikel / jawaban sebelumnya — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- ✅ `PRD-05` Studio dokumen + versi (F11) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `PRD-06` Template profesional (F14) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `PRD-07` Kalkulator profesional — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `PRD-08` Deep research (Wikipedia/EuropePMC/recent) bertahap — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `PRD-09` Notulen dari rekaman (faster-whisper + model lokal) — Win: IMPLEMENTED (diuji di PC bara) · Mac: NOT TESTED (P1)
- 🟡 `PRD-10` Meeting observer live (audio sistem loopback) — Win: IMPLEMENTED · PREVIEW · Mac: NOT IMPLEMENTED (loopback ditolak di non-win32) (P1)
- ⚪ `PRD-11` Speaker diarization — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- ⛔ `PRD-12` Google Calendar/Gmail/Drive/Docs/Slides (OAuth) — Win: BLOCKED · Mac: BLOCKED (P1)
- ✅ `PRD-13` Pencarian file lokal + indeks isi (F12) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `PRD-14` Pencarian lowongan kerja — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)

## Cross-Device

- ✅ `XDV-01` PhoneBridge HTTPS LAN + pairing QR P-256 + izin per perangkat — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- ✅ `XDV-02` Suara dari HP (AudioWorklet) → PC → TTS — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- ✅ `XDV-03` Sinkron tugas/pengingat/chat + antrean offline — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `XDV-04` Remote via Tailscale/overlay (off default) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⛔ `XDV-05` Relay VPS — Win: BLOCKED · Mac: BLOCKED (P3)
- 🟡 `XDV-06` Android companion — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⚪ `XDV-07` Wake-on-LAN — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P3)

## Skills & Integrations

- 🟢 `SKL-01` MCP client (filesystem, memory, playwright) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `SKL-02` Impor skill teks + Skill Guardian — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟢 `SKL-03` Galeri / paket skill (F24) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟡 `SKL-04` Upscayl / Buzz — Win: IMPLEMENTED · NOT TESTED · Mac: NOT TESTED (P3)
- ⚫ `SKL-05` Meetily — Win: Dinonaktifkan · Mac: Dinonaktifkan (P3)
- ⛔ `SKL-06` Home Assistant (REST) + rutinitas + PIN pemilik — Win: BLOCKED · Mac: BLOCKED (P2)
- ⚪ `SKL-07` Discord / Telegram / WhatsApp bot — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- ⚪ `SKL-08` MCP server (ABUD sebagai server) — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P3)

## Security & Privacy

- 🟢 `SEC-01` Electron hardening (contextIsolation, sandbox, CSP, navigasi diblokir) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `SEC-02` IPC tervalidasi zod + cek sender frame — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `SEC-03` API key terenkripsi OS (safeStorage: DPAPI/Keychain) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `SEC-04` Konfirmasi native untuk aksi mutasi — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟢 `SEC-05` Tanpa eksekusi shell dari output model — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P0)
- 🟡 `SEC-06` Audit log aktivitas — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟡 `SEC-07` Tingkat akses Level 0–4 — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P1)
- 🟡 `SEC-08` Ghost / privacy mode — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- 🟢 `SEC-09` Dependency audit (npm audit) — Win: - · Mac: - (P2)

## Performance & Stability

- 🟡 `PRF-01` Monitor CPU/RAM/GPU nyata — Win: IMPLEMENTED (nvidia-smi) · Mac: PARTIAL (CPU/RAM saja) (P1)
- 🟢 `PRF-02` Batas resource lokal (checkLocalBudget) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P2)
- ⚪ `PRF-03` Auto-updater (signed, rollback) — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P0)
- ⚪ `PRF-04` Backup/restore data pengguna — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P0)
- 🟢 `PRF-05` Single instance + tray + minimize to tray — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED (tray, bukan menu bar native) (P2)
- 🟢 `PRF-06` Installer Windows NSIS + portable — Win: BLOCKED (belum dipasang di PC nyata) · Mac: - (P1)
- 🟢 `PRF-07` DMG macOS arm64 + x64 — Win: - · Mac: BLOCKED (belum dibuka di Mac nyata) (P1)

## UI/UX

- ✅ `UIX-01` Tema merah-hitam + 3D core + avatar wireframe — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `UIX-02` Avatar bereaksi pada state nyata — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- 🟢 `UIX-03` Global hotkey (CommandOrControl+Shift+Space) — Win: IMPLEMENTED · NOT TESTED · Mac: IMPLEMENTED · NOT TESTED (P3)
- ⚪ `UIX-04` Menu bar assistant / mini mode / floating — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P2)
- ⚪ `UIX-05` Approval center / security dashboard — Win: NOT IMPLEMENTED · Mac: NOT IMPLEMENTED (P1)
- ⚪ `UIX-06` Onboarding izin macOS — Win: - · Mac: NOT IMPLEMENTED (P1)
