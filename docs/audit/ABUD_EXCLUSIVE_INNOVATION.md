# ABUD — Exclusive Innovation Plan

Evaluasi 19 konsep eksklusif terhadap source `ceb91a1`. Tidak ada klaim bahwa konsep ini belum pernah dibuat kompetitor; nilai diferensiasi ada pada integrasi, kejujuran, efisiensi, dan biaya nol.

## Penggabungan (19 konsep → 7 modul)
Konsep yang tumpang tindih digabung agar tidak membuat modul berlebih:

| Modul gabungan | Konsep yang dilebur | Basis existing | Kondisi |
|---|---|---|---|
| **1. CORTEX** | CORTEX, RESOURCE GOVERNOR, GHOST MODE, CONTEXT SWITCH | `core/model-router.ts`, `smart-router.ts`, `provider-router.ts`, `resource.ts`, `trace-learning.ts`, `free-policy.ts` | Sebagian tersedia; dapat dikembangkan dari modul existing |
| **2. GUARDIAN** | GUARDIAN, SHADOW RUN, BLACK BOX, TRUST ENGINE | `safety.ts`, `orchestrator.ts` ledger, `undo.ts`, `skill-guardian.ts`, dialog konfirmasi, `persona.ts` | Sebagian tersedia; butuh level akses, approval center, flight recorder |
| **3. MEMORY CORE** | MEMORY CORE, PERSONAL KNOWLEDGE GRAPH | `personal-memory.ts`, `semantic-memory.ts`, `knowledge-graph.ts`, `context-hub.ts` | Sebagian; butuh SQLite + FTS5 + vektor lokal + entitas |
| **4. WORKSPACE** | WORKSPACE, INTELLIGENT HANDOFF | `shared/handoff.ts`, `studio.ts`, `task-queue.ts` checkpoint | Modul baru di atas existing |
| **5. TASK FORCE** | TASK FORCE, LIVE COLLABORATION, COMMAND REPLAY | `task-queue.ts`, `workflow.ts`, `agent-team.ts`, `expert-council.ts`, `agent-profiles.ts` | Butuh task engine Plan→Verify→Recover |
| **6. SENTINEL + PULSE** | SENTINEL, PULSE | `proactive.ts`, `monitor.ts`, `inbox.ts`, `mission.ts`, `usage.ts`, `readiness.ts` | Sebagian; tambah monitor web/server/VPS dan dashboard real-time |
| **7. NEXUS** | NEXUS (+ FORGE untuk distribusi skill antar perangkat) | `phone.ts`, `connect/*`, `sync-client.ts`, `skill-gallery.ts` | Sebagian; relay VPS menunggu keputusan |

## Evaluasi per konsep
| Konsep | Tersedia sekarang | Sebagian | Dari modul existing | Modul baru | Riset lanjut | Tidak realistis di hardware | Potensi kompetitif |
|---|---|---|---|---|---|---|---|
| SENTINEL | briefing, monitor folder | ✔ | ✔ | monitor HTTP/SSL/SSH | — | — | Tinggi |
| NEXUS | PhoneBridge aman, sinkron, handoff | ✔ | ✔ | relay VPS, multi-PC | orkestrasi multi-komputer | — | Tinggi |
| CORTEX | 3 router, deteksi VRAM NVIDIA | ✔ | ✔ | satu kebijakan | belajar dari trace | — | **Tertinggi** (8 GB VRAM menuntut ini) |
| MEMORY CORE | key-value terenkripsi, recall | ✔ | ✔ | SQLite/FTS/vektor | konsolidasi otomatis | — | Tinggi |
| WORKSPACE | — | — | sebagian | ✔ | — | — | **Tertinggi** (kebutuhan nyata bara) |
| TASK FORCE | /team, /council | ✔ | ✔ | peran dengan tool & budget | — | >2 agent LLM lokal paralel di 8 GB VRAM | Sedang |
| COMMAND REPLAY | /workflow eksplisit | ✔ | ✔ | rekam & parameterisasi | — | — | Tinggi |
| GUARDIAN | konfirmasi, emergency stop, undo | ✔ | ✔ | level 0–4, approval center | — | — | **Tertinggi** (syarat semua otonomi) |
| GHOST MODE | routing privat lokal, free-policy | ✔ | ✔ | satu saklar + blok jaringan | — | — | Sedang |
| PULSE | Mission Control, usage | ✔ | ✔ | stream metrik real-time | — | — | Sedang |
| FORGE | impor skill + Guardian | ✔ | ✔ | generator skill terisolasi | sandbox eksekusi | — | Sedang |
| BLACK BOX | activity log, ledger | ✔ | ✔ | rekam per tugas + retensi | — | — | Tinggi |
| CONTEXT SWITCH | responseLength, thinking depth | ✔ | ✔ | profil mode | deteksi otomatis game/meeting | — | Sedang |
| LIVE COLLABORATION | barge-in, pause/lanjut | ✔ | ✔ | edit rencana saat berjalan | — | — | Sedang |
| INTELLIGENT HANDOFF | handoff HP↔PC | ✔ | ✔ | checkpoint lintas provider | — | — | Tinggi |
| TRUST ENGINE | persona jujur, ledger, label simulasi | ✔ | ✔ | label sumber per kalimat di UI | — | — | Tinggi (diferensiasi ABUD) |
| RESOURCE GOVERNOR | checkLocalBudget, gpuModelPlan | ✔ | ✔ | antrean inferensi lokal | — | — | Tinggi |
| PERSONAL KNOWLEDGE GRAPH | graf leksikal catatan | ✔ | ✔ | entitas & relasi | ekstraksi entitas lokal | Neo4j tidak perlu (SQLite cukup) | Sedang |
| SHADOW RUN | dialog konfirmasi | ✔ | ✔ | pratinjau diff/perintah | — | — | Tinggi |

## Prioritas inovasi
1. **GUARDIAN** (fondasi wajib sebelum otonomi lebih tinggi).
2. **WORKSPACE + MEMORY CORE** ("lanjutkan proyek kemarin").
3. **CORTEX** (stabilitas di RTX 3060 Ti 8 GB dan Apple Silicon).
4. **TASK FORCE / COMMAND REPLAY** setelah tiga di atas.
5. **SENTINEL + PULSE**, **NEXUS relay** mengikuti.
