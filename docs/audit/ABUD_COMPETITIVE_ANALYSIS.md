# ABUD — Competitive Analysis (29 Nov 2026)

**Cara membaca keyakinan data:** **Tinggi** = halaman resmi dibaca langsung pada tanggal audit. **Sedang** = hanya judul/headline hasil pencarian dari sumber resmi atau media; detail belum dibaca. **UNKNOWN** = tidak diverifikasi. Tidak adanya fitur di satu halaman tidak dianggap kompetitor tidak memilikinya.

## 1. Profil kompetitor
| Produk | Ringkasan terverifikasi | Lisensi / harga | Keyakinan | Sumber |
|---|---|---|---|---|
| **OpenClaw** | Asisten open-source yang berjalan di komputer sendiri dan bekerja lewat kanal pesan (Discord, iMessage, Slack, Teams, Telegram, WhatsApp, Signal, dll.). Skills/plugins dengan hub berbagi (ClawHub). Gateway sebagai control plane (UI, CLI, TUI). Pengirim DM tidak dikenal harus dipasangkan/disetujui. Ada panduan sandboxing; tanpa itu tool berjalan di host. Installer macOS/Linux/Windows/WSL2, aplikasi native termasuk iOS/Android | MIT | Tinggi (repo); heartbeat/cron: UNKNOWN di halaman yang dibaca | github.com/openclaw/openclaw |
| **OpenJarvis** | Framework AI personal local-first (riset terkait Stanford). Tiga pilar: primitive agent on-device; evaluasi yang memperhitungkan energi, FLOPs, latensi, biaya; learning loop dari trace lokal. Installer menyiapkan uv, venv, Ollama, model awal. 8 agent bawaan; impor skill dari OpenClaw/GitHub. Python + Rust + Tauri | Apache-2.0 | Tinggi | github.com/open-jarvis/OpenJarvis, zip v1.0.5 di project files |
| **PersonalJarvis** (tbckdev) | Fork dengan 0 bintang dari proyek upstream; README: super-app agent desktop Win/Mac/Linux, wake word custom, interupsi, dikte, kontrol klik/ketik/baca layar dengan tingkat risiko (safe/monitor/ask/block), memori wiki lokal, marketplace 40+ plugin/MCP | Apache-2.0 (rilis ≤1.6.0 MIT) | Sedang (ringkasan model atas README) | github.com/tbckdev/PersonalJarvis |
| **Jarvis AI Assistant for Windows** | Aplikasi Windows 10/11 (Microsoft Store), 70+ tool (file, shell, git, Docker, browser, Jira), routing multi-LLM (Claude, OpenAI, Gemini, Groq, OpenRouter, Ollama, llama.cpp bawaan), suara beta (Whisper lokal/cloud; Kokoro, Edge, OpenAI, ElevenLabs), mode privasi Strict/Guarded/Relaxed, rutinitas SQLite, Android companion via Tailscale | US$9,99 sekali bayar (promo); lisensi UNKNOWN | Tinggi | jarvis.loan (canonical jarvis.institute) |
| **OpenAI dots** | Agent proaktif always-on dengan komputer & browser cloud sendiri; GPT-6 Astra (+GPT-6.1 Terra sejak 3 Nov 2026); 4.000+ aplikasi via plugin; akses dari ChatGPT, Slack, Teams, panggilan suara; dapat diberi izin memakai laptop pengguna; Custom Rules allow/approve/block; Activity View | Termasuk di ChatGPT Pro / Business Premium; harga dot tambahan UNKNOWN | Tinggi | openai.com/index/introducing-dots |
| **Perplexity Personal Computer** | Berjalan di app Perplexity macOS (macOS 15+, ideal Mac mini selalu menyala); menyerahkan tugas web ke browser Comet; izin Accessibility, Screen & System Audio Recording, Full Disk Access satu per satu; hanya melihat folder/layanan yang dihubungkan; HP untuk 2FA, persetujuan aksi sensitif, dan memulai tugas jarak jauh | Harga UNKNOWN; khusus Mac | Tinggi | perplexity.ai/personal-computer-setup |
| **Claude / Claude Code** | Computer use, MCP, subagent, tool use (pengetahuan umum auditor; halaman tidak dibaca ulang) | Berbayar | UNKNOWN untuk detail terbaru | anthropic.com |
| **Google Gemini** | Gemini Live, multimodal real-time (tidak dibaca ulang) | — | UNKNOWN | gemini.google.com |
| **Microsoft Copilot (Windows)** | Headline resmi: "Hey Copilot" wake word, Copilot Vision, Copilot Actions (agent yang mengerjakan tugas di Windows) mulai ke Windows Insider Nov 2025 | — | Sedang | blogs.windows.com (17 Nov 2025, 16 Okt 2025) |
| **Apple Intelligence / Siri AI** | Headline resmi Apple Newsroom: "Siri AI" diumumkan Juni 2026 dan tersedia September 2026; media melaporkan pemahaman layar | — | Sedang | apple.com/newsroom/2026/06, /2026/09 |
| **Raycast** | Headline: harga AI pindah ke kredit (Sep 2026), Raycast 2.x dengan AI agent, BYOK/model lokal, Windows & iOS | Freemium + Pro/kredit | Sedang | raycast.com/blog/changing-how-raycast-ai-is-priced |
| **Rewind / Limitless** | Headline: Meta mengakuisisi Limitless (eks-Rewind) Des 2025; aplikasi Mac dihentikan | — | Sedang | 9to5mac.com 2025/12/05, limitless.ai |
| **Home Assistant** | Platform smart home lokal (ABUD sudah punya adapter REST) | Apache-2.0 | Pengetahuan umum | home-assistant.io |
| **n8n** | Workflow automation visual; node Fish Audio 0.5.0 menambah drama-3 (changelog Fish 27 Nov 2026) | fair-code | Sedang | docs.fish.audio/changelog |
| Alfred, Keyboard Maestro, Apple Shortcuts, BetterTouchTool, MacWhisper | Tidak diverifikasi pada audit ini | — | UNKNOWN | — |

**Fish Audio (dependency, bukan kompetitor):** model TTS resmi: `s2.1-pro`, `s2.1-pro-free` (gratis s.d. 30 Nov 2026), `s2-pro`, `s1` (pensiun 31 Des 2026), dan **`drama-3`** (rilis 13 Okt 2026; mendukung kamus pelafalan & IPA sejak 6 Nov, audio infill sejak 18 Nov). Sumber: docs.fish.audio models overview + changelog. Keyakinan Tinggi.

## 2. Matriks kemampuan
Legenda ABUD: ✅ VERIFIED · 🟢 IMPLEMENTED · 🟡 PARTIAL · ⚪ MISSING · ⛔ BLOCKED. Kompetitor: ✔ terverifikasi di sumber · ? UNKNOWN · — tidak diklaim di sumber yang dibaca.

| Kategori | ABUD (status) | OpenClaw | OpenJarvis | Jarvis Win | dots | Perplexity PC | Copilot Win | Prioritas ABUD |
|---|---|---|---|---|---|---|---|---|
| Local-first / LLM lokal | 🟢 Ollama, Jan (✅ di PC bara) | ✔ (berjalan di host) | ✔ inti | ✔ | — (cloud) | — (cloud) | ? | jaga |
| Routing multi-provider | 🟢 3 router terpisah | ✔ via plugin | ✔ | ✔ | ✔ | ? | ? | P1 satukan |
| Suara natural + interupsi | ✅ loop (sintetis), 🟡 barge-in off | ? | ? | ✔ beta | ✔ panggilan | ? | ✔ Hey Copilot | P1 |
| Wake word custom | ⛔ butuh model | ? | ? | ? | ? | ? | ✔ | P1 |
| Kontrol desktop | 🟡 Windows UIA saja | ✔ tool di host | ? | ✔ shell/file | ✔ laptop dgn izin | ✔ Accessibility | ✔ Actions | P1 + mac |
| Pemahaman layar | 🟡 Windows | ? | ? | ? | ✔ | ✔ | ✔ Vision | P1 |
| Browser agent | 🟢 Playwright MCP | ? | ? | ✔ | ✔ browser cloud | ✔ Comet | ? | P2 |
| Kanal pesan (Discord/Telegram/WA) | ⚪ | ✔ 20+ kanal | ? | — | ✔ Slack/Teams | — | — | P2 |
| Always-on proaktif / heartbeat | 🟡 briefing, monitor folder | ? | ? | ✔ rutinitas | ✔ inti | ✔ Mac selalu menyala | ? | P2 SENTINEL |
| Persetujuan aksi dari HP | 🟡 PhoneBridge (izin per perangkat), belum approval center | ✔ pairing DM | ? | — | ✔ rules | ✔ inti | ? | P2 |
| Memori jangka panjang | 🟢 leksikal + embedding opt-in | ✔ lokal | ✔ trace | ✔ lokal | ✔ belajar dari feedback | ? | ? | P1 Memory Core |
| Marketplace skill | 🟢 galeri lokal | ✔ ClawHub | ✔ impor | ? | ✔ 4.000+ app | ✔ 100+ konektor | ? | P2 |
| Dokumen Office nyata | ✅ | ? | ? | ? | ✔ (artifact) | ? | ✔ | jaga |
| Smart home | ⛔ HA (simulator ✅) | ? | ? | — | ? | — | — | P3 |
| Paritas Windows + macOS | 🟡 build ✅ CI, fitur inti Windows saja | ✔ | ✔ | — Windows saja | n/a | — Mac saja | — Windows | **P0/P1** |
| Biaya | gratis, opt-in, tanpa top-up | gratis (biaya model) | gratis | $9,99 | langganan | ? | termasuk Windows | keunggulan |

## 3. Gap analysis (paling berdampak)
1. **Otonomi multi-langkah dengan verifikasi** — dots, Perplexity PC, Copilot Actions memposisikan agent yang menyelesaikan tugas berjam-jam. ABUD punya antrean tugas tetapi tanpa tool dan tanpa replan.
2. **Paritas macOS** — kompetitor open-source (OpenClaw, OpenJarvis) lintas OS; Perplexity PC justru Mac-first. ABUD di Mac saat ini terutama chat + dokumen.
3. **Kanal dan persetujuan jarak jauh** — OpenClaw (kanal pesan) dan Perplexity (approval dari HP) menutup "kerja saat pengguna jauh". ABUD punya PhoneBridge aman tetapi belum approval center.
4. **Wake word & suara streaming** — Copilot punya wake word; ABUD belum punya model "ABUD".
5. **Memori proyek** — "lanjutkan proyek kemarin" belum bisa.

## 4. Keunggulan ABUD yang nyata (dengan bukti)
- **Kejujuran eksekusi** sebagai desain (ledger, eval kejujuran 3/3, label simulasi) — kompetitor tidak diverifikasi memiliki hal yang sama, jadi ini **diferensiasi, bukan klaim superior**.
- **Biaya nol yang dijaga kode**: tidak ada fallback berbayar otomatis (`free-voice.ts`), batas harian Groq.
- **Bahasa Indonesia sehari-hari** (slang, STT tidak sempurna) dengan eval 23/23 dan deteksi emosi.
- **PhoneBridge kriptografis tanpa cloud** (LAN + P-256), cocok dengan privasi.
- **Hybrid privasi**: konteks privat dipaksa lokal.

## 5. Peluang kompetitif
- Gabungkan GUARDIAN + approval dari iPhone → setara pola Perplexity/dots, tetapi lokal dan gratis.
- CORTEX hardware-aware (RTX 3060 Ti 8 GB, Apple Silicon unified memory) → mengikuti prinsip efisiensi OpenJarvis (Apache-2.0, boleh dipelajari dengan atribusi).
- Workspace proyek + checkpoint → menjawab "lanjutkan proyek kemarin", kebutuhan bara yang paling sering.
- Kanal Discord (bara punya bot Discord di VPS) sebagai channel adapter pertama, tanpa mengganggu bot produksi.

## Sumber
- https://github.com/openclaw/openclaw
- https://github.com/open-jarvis/OpenJarvis
- https://github.com/tbckdev/PersonalJarvis
- https://www.jarvis.loan/
- https://openai.com/index/introducing-dots/
- https://www.perplexity.ai/personal-computer-setup
- https://docs.fish.audio/developer-guide/models-pricing/models-overview
- https://docs.fish.audio/changelog
- https://blogs.windows.com/windows-insider/2025/11/17/copilot-on-windows-copilot-actions-begins-rolling-out-to-windows-insiders/
- https://www.apple.com/newsroom/2026/06/apple-introduces-siri-ai-a-profoundly-more-capable-and-personal-assistant/
- https://www.raycast.com/blog/changing-how-raycast-ai-is-priced
- https://9to5mac.com/2025/12/05/rewind-limitless-meta-acquisition/
