# ABUD OS vs OpenJarvis desktop-v1.0.5 — Parity Matrix

Status: **Melampaui** = ABUD punya kemampuan yang sama plus perilaku yang terverifikasi lebih baik. **Setara** = kemampuan sebanding. **Gap** = OpenJarvis punya, ABUD belum. **Sengaja tidak diambil** = bertentangan dengan kebijakan ABUD (privasi, tanpa biaya).
Bukti "terverifikasi" berarti ada test otomatis atau screenshot di `EVIDENCE/`. Benchmark live OpenJarvis tidak dijalankan (lihat `BENCHMARK_REPORT.md`), jadi "Melampaui" di sini berdasarkan perbandingan kode, bukan adu performa langsung.

| Area | OpenJarvis 1.0.5 | ABUD OS final | Status | Bukti |
|---|---|---|---|---|
| Loop agent / ReAct | `agents/orchestrator.py`, native ReAct | `electron/core/orchestrator.ts`: ledger state (planned → running → waiting_permission → success/failed/cancelled/unverified), validasi skema, gate izin | Melampaui | `tests/orchestrator.test.ts` |
| Loop guard | `loop_guard.py` (repeat + alternating) | Port yang sama + tolak mutasi identik berulang | Setara+ | `tests/orchestrator.test.ts` |
| Verifikasi klaim | Tidak ada rekonsiliasi jawaban vs hasil tool | `reconcile()` menandai klaim "berhasil" yang tak didukung ledger | Melampaui | test orchestrator |
| Kompresi konteks | `sessions/compression.py` | `compress()` menjaga pasangan tool-call/result | Setara | test orchestrator |
| Routing model | Heuristic router + complexity | `model-router.ts`: kompleksitas, kapabilitas, RAM, privasi; model yang dipin tidak diganti diam-diam | Melampaui (privasi) | `tests/intel-core.test.ts` |
| Konteks percakapan / workspace | Session memory umum | Unified Context Hub per chat: provenance, privasi, TTL 15 menit, revoke akun, error tidak disimpan | Melampaui | test intel-core, screenshot 05/06 |
| Follow-up bahasa Indonesia informal | Tidak ada (berbasis LLM, Inggris) | Normalizer + planner follow-up ("bacain yang pertama", "ringkas dong", "simpan ke docs") tanpa LLM | Melampaui | `EVIDENCE/benchmark/` |
| Prompt injection | `injection_scanner.py` (Inggris) | Port + pola Indonesia, eksfiltrasi kredensial, pemutus delimiter, wrapper data tak tepercaya | Melampaui | benchmark 5/5, 0 false positive |
| Google Workspace | Connectors Gmail/GCal/GDrive/Tasks/Contacts | Ada; output bahasa alami Indonesia, JSON mentah hanya di mode diagnostik | Setara+ | `direct-execution-test` |
| Notion, Obsidian, Outlook, Dropbox, Spotify, Strava, Oura, Apple Health | Connectors | Belum ada | Gap | — |
| Kanal pesan (Slack, Telegram, WhatsApp, Matrix, 30+) | `channels/` | Belum ada (Discord terencana) | Gap | — |
| Protokol A2A | `a2a/` | Agent team lokal, tanpa protokol A2A | Gap | — |
| Engine lokal | Ollama, vLLM, llama.cpp, cloud | Ollama + Groq free tier | Sengaja terbatas (tanpa biaya) | `NO_API_BILLING.md` |
| Speech | Whisper/TTS adaptors | STT lokal, TTS lokal Windows/macOS (voice Indonesia), Drama 3 default | Setara | `local-voice` test |
| Computer control | Tools desktop | Desktop tools + konfirmasi; shell arbitrer ditolak | Setara | test desktop-tools |
| Deep research | Example deep_research | Browser research + article reader + sumber | Setara | test browser-research |
| Skills / MCP | skills/, mcp/ | Universal Skill Engine + MCP SDK | Setara | test skills |
| Telemetri | PostHog | Tidak ada telemetri | Sengaja tidak diambil | — |
| UI desktop | Tauri + React (Chat, Agents, Dashboard, Logs, Settings) | Electron + React, black-crimson, 3D Intelligence Core + avatar holografik, Agent Center live | Melampaui (visual) | `EVIDENCE/screenshots/` |
| Fallback grafis | — | Tier adaptif, pause saat tersembunyi, pemulihan context loss, fallback 2D statis | Melampaui | `tests/core3d.test.ts` |
| Installer | Tauri bundles | NSIS Setup + Portable (Win), DMG x64/arm64 via CI | Sebagian (lihat CROSS_PLATFORM_STATUS) | `INSTALLERS/` |

## Ringkasan
- Melampaui di: konteks/follow-up Indonesia, verifikasi tindakan, privasi routing, injection scanning, UI/3D.
- Gap yang tersisa dan jujur: konektor non-Google, kanal pesan, A2A, engine selain Ollama/Groq.
