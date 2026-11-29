# ABUD — Architecture Analysis

Commit `ceb91a1`. Diagram dibuat dari source, bukan dari dokumentasi lama.

## 1. Arsitektur saat ini

```mermaid
flowchart LR
  subgraph Renderer["Renderer (React 19, sandbox, CSP)"]
    App[App.tsx 108 KB<br/>chat, settings, panel]
    Voice[voice.ts / voice-session.ts<br/>AudioWorklet, VAD energi]
    Core3D[core3d/*<br/>Three.js core + avatar]
    Panels[Agent/Mission/Inbox/Studio/<br/>Home/Meeting/Skills panels]
  end
  Preload[preload.ts<br/>daftar metode]
  subgraph Main["Main process (Electron 45)"]
    IPC[main.ts 273 KB<br/>abud:call + zod]
    Router[Router perintah<br/>≈597 regex]
    Agent[agent loop + 30 tool<br/>actions.ts]
    Orch[core/orchestrator<br/>ledger, verify, compress]
    Prov[providers.ts<br/>Groq · Ollama · Jan · Gemini · Fish]
    Store[(store.ts<br/>abud-data.json + safeStorage)]
    Mem[(personal-memory.bin<br/>semantic-memory)]
    Queue[(task-queue.json<br/>scheduler reminders.json)]
    Skills[skill-hub MCP<br/>filesystem · memory · playwright]
    Py[[Python helpers<br/>documents, dataset, stt, wake]]
    Win[[windows.ps1<br/>UIA, SendInput, network]]
    Phone[phone.ts HTTPS :3210<br/>connect/* signed]
    Home[home/* Home Assistant]
  end
  App <--> Preload <--> IPC
  Voice --> Preload
  IPC --> Router --> Agent --> Orch
  Agent --> Prov
  Agent --> Skills
  Agent --> Py
  Agent --> Win
  IPC --> Store & Mem & Queue
  Phone --> IPC
  IPC --> Home
```

**Hubungan modul utama**
| Modul | Lokasi | Fungsi | Input → Output | Dependency | Status |
|---|---|---|---|---|---|
| IPC dispatcher | `electron/main.ts` (173 `case`) | semua metode renderer/HP | `{method,input}` → hasil/event | zod, semua modul | IMPLEMENTED, monolit |
| Router perintah | `main.ts`, `uat-routing.ts`, `workflow.ts`, `public-session.ts` dll. | cocokkan perintah | teks → handler | regex | PARTIAL |
| Agent loop | `main.ts:1843`, `agent.ts`, `actions.ts` | tool-calling | pesan → tool call → hasil | providers | IMPLEMENTED |
| Orchestrator | `core/orchestrator.ts` | ledger, verifikasi klaim, loop guard | langkah → status | — | IMPLEMENTED |
| Model router | `core/model-router.ts`, `smart-router.ts`, `provider-router.ts`, `trace-learning.ts` | pilih model | teks/kompleksitas → model | resource.ts | IMPLEMENTED, tumpang tindih |
| Provider | `providers.ts`, `groq-hybrid.ts`, `free-voice.ts` | HTTP ke LLM/STT/TTS | request → stream/biner | fetch | IMPLEMENTED |
| Store | `store.ts` | preferensi, riwayat, key | JSON atomik (rename) | safeStorage | VERIFIED (persist) |
| Memory | `personal-memory.ts`, `semantic-memory.ts`, `knowledge-graph.ts` | ingat & cari | teks → hasil | Ollama embed | IMPLEMENTED |
| Task engine | `task-queue.ts`, `background-agent.ts`, `scheduler.ts` | antrean & jadwal | tugas → output teks | — | IMPLEMENTED |
| Skills | `skill-hub.ts`, `skill-import.ts`, `skill-guardian.ts` | MCP & skill teks | tool → hasil | @modelcontextprotocol/sdk | IMPLEMENTED |
| Desktop Windows | `windows.ps1`, `desktop-tools.ts`, `window-control.ts`, `desktop-navigation.ts` | UIA/SendInput | JSON stdin → JSON | PowerShell | PLATFORM EXCLUSIVE |
| PhoneBridge | `phone.ts`, `connect/*`, `src/phone.ts` | HP ↔ PC | HTTPS signed → IPC | node-forge, WebCrypto | VERIFIED (Chromium) |

## 2. Alur kunci

### Chat & routing lokal-cloud
```mermaid
flowchart TD
  U[Ucapan / teks] --> FU{planFollowUp?}
  FU -- ya --> CH[context-intel → data asli di hub]
  FU -- tidak --> R{Regex fast-path cocok?}
  R -- ya --> H[Handler deterministik]
  R -- tidak --> P{Konteks privat / secret?}
  P -- ya --> L[Ollama lokal]
  P -- tidak --> G{Groq opt-in & kuota?}
  G -- ya --> GQ[Groq satu giliran ter-buffer]
  GQ -- 429/timeout/tool --> CD[cooldown] --> L
  G -- tidak --> L
  L -- Ollama tidak ada --> D[Mode deterministik + alasan spesifik]
```

### Suara
```mermaid
sequenceDiagram
  participant Mic as Mic (getUserMedia AEC/NS/AGC)
  participant VAD as VAD energi
  participant STT as STT (Groq Whisper opt-in / faster-whisper lokal)
  participant Brain as Chat router
  participant TTS as TTS (Fish drama-3 / s2.1-pro-free / SAPI / say)
  Mic->>VAD: frame
  VAD->>STT: ucapan selesai (silenceMs)
  STT->>Brain: teks (batch, bukan streaming)
  Brain->>TTS: jawaban penuh
  TTS-->>Mic: putar MP3 setelah unduh penuh; barge-in (default off) memotong
```

### Kontrol komputer (Windows)
```mermaid
flowchart LR
  T[tool window_* / type] --> C{Konfirmasi desktop}
  C -- ditolak --> X[batal]
  C -- ya --> PS[windows.ps1 via stdin JSON]
  PS --> UIA[UI Automation: list/inspect/focus/Invoke]
  PS --> SI[SendInput per karakter + cek fokus & modifier]
  UIA --> V[hasil dilaporkan; klaim dibatasi ledger]
```
macOS: tidak ada jalur; `process.platform!=="win32"` → error.

### Memori
Percakapan → `abud-data.json`; `/memory set` → `personal-memory.bin` (terenkripsi); recall: `relevantHistory` (leksikal) + opsional embedding Ollama `/api/embed`; knowledge graph leksikal dari catatan; server MCP memory terpisah. Tidak ada konsolidasi, vector DB, atau entitas proyek.

### Batas keamanan
```mermaid
flowchart LR
  subgraph Untrusted
    Web[Halaman web / artikel]
    Doc[Dokumen / email]
    Skill[Skill impor]
    HP[Perangkat HP]
  end
  subgraph Trusted
    Main[Main process]
    Vault[(safeStorage)]
  end
  Web & Doc -->|data, injection guard| Main
  Skill -->|Guardian heuristik| Main
  HP -->|TLS + ECDSA + izin per perangkat| Main
  Main -->|dialog native| User((bara))
  Main --> Vault
```

### Sinkron perangkat
HP menyimpan cache IndexedDB + antrean offline; PC adalah sumber kebenaran; handoff membuka percakapan di perangkat lain. Remote via overlay (Tailscale) opsional dan off. Relay VPS belum ada.

## 3. Kelemahan arsitektur
1. **Monolit main.ts** dengan dispatcher, router, agent, dan logika fitur bercampur; harness tes meng-eval potongan teksnya.
2. **Platform logic tersebar**: 40 pemeriksaan `process.platform` langsung di modul fitur, bukan di adapter.
3. **Tiga router model + regex router** tanpa satu sumber kebijakan.
4. **Dua lapis memori paralel** (internal + MCP memory) tanpa sinkron.
5. **Task engine tanpa tool**: background task hanya inferensi teks, sehingga otonomi terbatas.
6. **Penyimpanan JSON tunggal** untuk riwayat.

## 4. Arsitektur usulan (kompatibel, bertahap)
```mermaid
flowchart TB
  subgraph Core["ABUD Core (shared TypeScript)"]
    AI[AI Engine / CORTEX router]
    ORC[Agent Orchestrator + Task Engine<br/>Plan→Execute→Observe→Verify→Recover→Report]
    MEM[Memory Core + Workspace<br/>SQLite + FTS5 + vektor lokal]
    VOI[Voice Engine]
    VIS[Vision Engine]
    SEC[Guardian: level akses, approval, black box]
    SKL[Skills Engine manifest v2]
    COM[Nexus: perangkat & channel]
  end
  subgraph PAL["Platform Adapter Layer (interface sama)"]
    WA[Windows Adapter<br/>UIA, SendInput, WASAPI, nvidia-smi]
    MA[macOS Adapter<br/>AX, CGEvent, ScreenCaptureKit, afplay, powermetrics*]
    LA[Linux Adapter<br/>AT-SPI, xdotool/portal]
  end
  Core --> PAL
```
`*` sensor yang butuh hak admin ditampilkan "unavailable", bukan angka palsu. Detail interface di [ABUD_PLATFORM_ADAPTER_ARCHITECTURE.md](ABUD_PLATFORM_ADAPTER_ARCHITECTURE.md).

Prinsip migrasi: tidak ada rewrite; modul existing dipindah di balik interface satu per satu, setiap langkah dengan tes sebelum-sesudah yang sama.
