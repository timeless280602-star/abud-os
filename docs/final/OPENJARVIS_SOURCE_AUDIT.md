# OpenJarvis desktop-v1.0.5 — Source Audit Coverage

Sumber: `OpenJarvis-desktop-v1.0.5.zip` (Apache-2.0), diekstrak ke direktori kerja terpisah; file asli tidak diubah. Total 2207 file.

**Kejujuran cakupan:** "Dibaca detail" = file dibaca baris per baris dan logikanya dipindahkan/dibandingkan. "Dipindai" = struktur, nama fungsi, dan docstring ditinjau untuk perbandingan fitur, tidak baris per baris. Tidak ada klaim bahwa seluruh 2.207 file dibaca detail.

## Per direktori

| Area | File | Kedalaman |
|---|---:|---|
| `src/` | 954 | Lihat tabel modul |
| `frontend/` | 138 | Dipindai: pages (Chat, Agents, Dashboard, DataSources, Logs, Settings), CommandPalette, ApprovalBell, SystemPulse — bahan perbandingan UI |
| `rust/` | 146 | Dipindai: crate openjarvis-agents (loop_guard.rs sama dengan versi Python) |
| `tests/` | 742 | Dipindai untuk memahami perilaku yang diharapkan dari modul yang diport |
| `docs/` | 99 | Dipindai |
| `examples/` | 43 | Dipindai (deep_research, multi_model_router, doc_qa, daily_digest) |
| `deploy/` | 14 | Dipindai (systemd, docker, launchd, windows) |
| `scripts/` | 17 | Dipindai |
| `configs/` | 12 | Dipindai |
| `.github/` | 23 | Dipindai (workflow build desktop Tauri) |
| `desktop/` | 2 | Dipindai (Tauri shell) |
| `assets/` | 4 | — |

## Modul `src/openjarvis/`

| Modul | File .py | Kedalaman review | Keputusan untuk ABUD |
|---|---:|---|---|
| `a2a` | 5 | Dipindai | Multi-agent ABUD memakai agent-team lokal; protokol A2A = gap |
| `agents` | 54 | Dibaca detail: orchestrator.py, loop_guard.py; dipindai: native_react, hybrid/* | Diport: loop guard + loop orkestrasi → electron/openjarvis-agent.ts, electron/core/orchestrator.ts |
| `analytics` | 7 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `bench` | 6 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `channels` | 34 | Dipindai: 30+ adaptor pesan (Slack, Telegram, WhatsApp, Discord, Matrix, dll.) | Tidak diambil: ABUD fokus asisten desktop pribadi; Discord sudah ada sebagai ekstensi terencana. Dicatat sebagai gap di parity matrix |
| `cli` | 58 | Dipindai | Tidak relevan (ABUD aplikasi GUI) |
| `connectors` | 41 | Dipindai: Gmail, GCal, GDrive, Tasks, Contacts, Notion, Obsidian, Outlook, RSS, retriever/hybrid_search | Setara untuk Google Workspace (ABUD punya OAuth lokal sendiri). Notion/Obsidian/Outlook = gap |
| `core` | 8 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `daemon` | 4 | Dipindai | ABUD background agent setara |
| `engine` | 18 | Dipindai: ollama, vllm, llama.cpp, cloud engines | ABUD: Ollama + Groq free tier saja (sesuai kebijakan tanpa biaya) |
| `evals` | 147 | Dipindai: 147 file evaluasi/benchmark | Konsep dipakai untuk bench/context-bench.ts (deterministik) |
| `intelligence` | 2 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `learning` | 81 | Dibaca detail: routing/complexity.py, routing/router.py; dipindai: spec_search, distillation | Diport: model-router.ts (skor kompleksitas + router heuristik). Fine-tuning/distillation tidak diambil (butuh GPU/biaya) |
| `mcp` | 6 | Dipindai | ABUD sudah memakai @modelcontextprotocol/sdk |
| `memory` | 4 | Dipindai | ABUD sudah punya memory ranking + knowledge graph lokal |
| `mining` | 16 | Dipindai | Tidak relevan |
| `operators` | 4 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `prompt` | 2 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `recipes` | 3 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `sandbox` | 4 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `scheduler` | 4 | Dipindai | ABUD sudah punya Smart Routine/scheduled tasks |
| `security` | 20 | Dibaca detail: injection_scanner.py; dipindai: guardrails, secret scanning | Diport + diperluas: shared/intel/injection.ts (pola Indonesia, eksfiltrasi kredensial) |
| `server` | 26 | Dipindai: FastAPI server | Tidak relevan: ABUD memakai IPC Electron, bukan server HTTP lokal |
| `sessions` | 3 | Dibaca detail: compression.py | Diport: compress() menjaga pasangan tool-call/result |
| `skills` | 18 | Dipindai | ABUD Universal Skill Engine sudah ada |
| `speech` | 13 | Dipindai: whisper/faster-whisper, TTS adaptors | ABUD sudah punya STT/TTS lokal + Drama 3 (Fish) default; tidak diubah |
| `system` | 7 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `telemetry` | 19 | Dipindai: posthog/telemetry | Sengaja tidak diambil: ABUD tidak mengirim telemetri |
| `templates` | 2 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `tools` | 58 | Dipindai: file, shell, browser, web search, calculator, code | ABUD punya tool setara dengan konfirmasi; shell arbitrer tetap ditolak |
| `traces` | 4 | Dipindai | Tidak ada fitur yang hilang dari ABUD terkait modul ini |
| `workflow` | 6 | Dipindai | ABUD Natural Language Workflow setara |

## File yang diport (dengan header atribusi Apache-2.0)

| Upstream | ABUD |
|---|---|
| `src/openjarvis/agents/orchestrator.py` | `electron/openjarvis-agent.ts`, `electron/core/orchestrator.ts` |
| `src/openjarvis/agents/loop_guard.py` | `electron/openjarvis-agent.ts` (dipakai ulang oleh orchestrator) |
| `src/openjarvis/sessions/compression.py` | `electron/core/orchestrator.ts` → `compress()` |
| `src/openjarvis/learning/routing/complexity.py`, `router.py` | `electron/core/model-router.ts` |
| `src/openjarvis/security/injection_scanner.py` | `shared/intel/injection.ts` |

Atribusi lengkap: `third-party/openjarvis/NOTICE.md` dan `THIRD_PARTY_NOTICES.md`.
