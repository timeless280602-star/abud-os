# Feature Coverage Matrix — 26 fitur wajib

Penilaian manual dari kode dan tes di `d87c96c` (2026-11-28). Tidak ada fitur yang berstatus VERIFIED karena belum ada uji di perangkat/akun nyata untuk fitur-fitur ini.

Ringkasan: IN PROGRESS 10, TESTED 8, NOT STARTED 6, PARTIALLY VERIFIED 2

| # | Fitur | Status | Bukti (file) | Tes | Yang belum |
|---|---|---|---|---|---|
| F01 | Adaptive Thinking Engine | IN PROGRESS | electron/core/model-router.ts, electron/smart-router.ts, electron/groq-hybrid.ts | tests/smart-router.test.ts, tests/provider-router.test.ts | Routing berdasarkan kompleksitas ada; kontrol kedalaman berpikir eksplisit per tugas belum. |
| F02 | Self-Correction and Reflection Engine | NOT STARTED | electron/core/orchestrator.ts (loop guard saja) | — | Belum ada langkah verifikasi/kritik jawaban sebelum dikirim. |
| F03 | Continuous Context Awareness | PARTIALLY VERIFIED | electron/context-awareness.ts, shared/intel/context-hub.ts | tests/context-awareness.test.ts, tests/context.test.ts | Sengaja sekali-jalan (bukan pemantauan latar) demi privasi; mode berkelanjutan dengan izin belum. |
| F04 | Multi-Agent Expert Council | IN PROGRESS | electron/agent-team.ts | tests/agent-team.test.ts | Kolaborasi peran berurutan ada; debat/voting antar ahli belum. |
| F05 | Personalized Knowledge Graph | TESTED | electron/knowledge-graph.ts | tests/knowledge-graph.test.ts | Graf leksikal turunan, read-only; belum ada graf entitas persisten. |
| F06 | Always Available Assistant and Wake Word | IN PROGRESS | src/App.tsx (hands-free), src/voice-session.ts, python/wake.py (openWakeWord) | tests/voice-session.test.ts, scripts/handsfree-smoke.mjs | Hands-free, barge-in dan wake word openWakeWord (Python opsional, model bawaan, bukan kata "ABUD") ada; wake word belum diuji di PC nyata. |
| F07 | Daily Intelligence Briefing | TESTED | electron/briefing.ts, electron/proactive.ts | tests/proactive.test.ts | Hanya data lokal (jadwal, tugas, RAM); kalender Google/berita/cuaca belum. |
| F08 | Digital Secretary | TESTED | electron/smart-secretary.ts, src/SecretaryPanel.tsx | tests/smart-secretary.test.ts | Cari slot kosong dari data kalender; diuji dengan data tiruan, belum akun nyata. |
| F09 | Learn by Demonstration | NOT STARTED | — | — | Belum ada perekaman demonstrasi menjadi workflow. |
| F10 | Live Meeting Copilot | TESTED | electron/meeting-companion.ts, shared/meeting-voice.ts, src/MeetingPanel.tsx | tests/meeting-companion.test.ts, tests/meeting-voice.test.ts | Belum diuji pada rapat nyata. |
| F11 | ABUD Artifact Studio | IN PROGRESS | electron/actions.ts (document_create docx/pdf/xlsx/pptx/md) | tests/application-integration.test.ts | Pembuatan dokumen ada; studio penyuntingan/pratinjau terpadu belum. |
| F12 | Universal File Intelligence | IN PROGRESS | electron/actions.ts (document_read), electron/article-reader.ts | tests/article-reader.test.ts | Baca dokumen tunggal; indeks file lintas folder belum (sengaja tanpa indeks latar). |
| F13 | Intelligent Workflow Builder | TESTED | electron/workflow.ts, shared/routine.ts, electron/local-routine.ts | tests/workflow.test.ts, tests/routine.test.ts | Workflow eksplisit terbatas; pembangun visual belum. |
| F14 | Professional Template Marketplace | NOT STARTED | — | — | Belum ada katalog template; tanpa marketplace publik. |
| F15 | Universal Inbox | NOT STARTED | electron/google-workspace.ts (Gmail baca) | tests/google-workspace.test.ts | Gmail saja lewat Google Workspace; kotak masuk gabungan belum. |
| F16 | ABUD Mission Control | IN PROGRESS | src/AgentCenter.tsx, src/TaskQueuePanel.tsx | tests/task-queue.test.ts, tests/workspace-ui.test.ts | Panel tugas dan agen ada; satu layar kendali menyeluruh belum. |
| F17 | Persistent Background Agent | TESTED | electron/background-agent.ts, electron/task-queue.ts | tests/background-agent.test.ts, tests/persistent-tasks.test.ts | Inferensi teks terbatas tanpa tools; tindakan latar belum diizinkan. |
| F18 | Intelligent Event Monitoring | NOT STARTED | — | — | Belum ada pemantau event (file, email, perangkat). |
| F19 | Cross-Application and Cross-Device Workflow | IN PROGRESS | electron/application-integration.ts, electron/local-connect.ts, electron/connect/sync.ts | tests/application-integration.test.ts, tests/local-connect.test.ts, tests/connect-sync.test.ts | Lintas aplikasi di PC ada; dari HP bisa lihat tugas/pengingat/chat, jeda/lanjut/batal tugas dan tambah pengingat (antrean offline). Alur yang berpindah perangkat di tengah jalan belum. |
| F20 | Reversible Actions and Recovery | TESTED | electron/undo.ts | tests/undo.test.ts | Undo hanya sesi dan operasi buatan desktop. |
| F21 | Cross-Device ABUD | IN PROGRESS | electron/phone.ts, src/phone.ts, electron/connect/trusted-devices.ts, electron/connect/sync.ts, src/sync-client.ts, electron/connect/pc-control.ts | tests/phone.test.ts, tests/connect-sync.test.ts, tests/pc-control.test.ts, scripts/phone-smoke.mjs, scripts/connect-smoke.mjs | Klien web HP (LAN atau VPN pribadi) dengan perangkat tepercaya, sinkron tugas/pengingat/chat + antrean offline, dan kontrol PC terbatas (kunci layar, volume/media, Emergency Stop), diuji di Electron/Chromium; HP fisik, VPN nyata, buka aplikasi dan layar jarak jauh belum. |
| F22 | Hybrid Local and Cloud Intelligence | PARTIALLY VERIFIED | electron/groq-hybrid.ts, electron/local-intelligence.ts, electron/free-policy.ts | tests/groq-hybrid.test.ts, tests/free-intelligence.test.ts | Di PC bara: Ollama 0.40.19 + qwen3:4b menjawab benar (33 s termasuk memuat model) dan qwen2.5vl:7b membaca gambar uji; perpindahan otomatis saat Groq limit belum diukur. |
| F23 | ABUD Team Collaboration | NOT STARTED | — | — | Belum ada ruang kerja bersama multi-pengguna; butuh server (izin infrastruktur). |
| F24 | ABUD Skill Marketplace | IN PROGRESS | electron/skill-catalog.ts, electron/skill-import.ts, electron/skill-guardian.ts, src/SkillsPanel.tsx | tests/skill-catalog.test.ts, tests/skill-import.test.ts, tests/skill-guardian.test.ts | Katalog lokal + impor dengan pemeriksaan keamanan; marketplace daring belum. |
| F25 | Intelligent Cost Optimizer | IN PROGRESS | electron/free-policy.ts, electron/smart-router.ts, electron/trace-learning.ts | tests/free-intelligence.test.ts, tests/trace-learning.test.ts | Kebijakan gratis-dulu dan routing jejak ada; laporan biaya/token per tugas belum. |
| F26 | ABUD Smart Home Intelligence | TESTED | shared/home/, electron/home/, src/HomePanel.tsx | tests/home.test.ts, tests/home-assistant.test.ts | Simulator berlabel + fixture HA; belum ada perangkat nyata. |
