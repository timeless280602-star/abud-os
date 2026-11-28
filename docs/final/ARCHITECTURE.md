# Architecture

```
Renderer (React 19, Vite)                     Main process (Electron 45)
 ├─ App.tsx (shell, chat, settings)            ├─ main.ts: IPC dispatch (zod ipcSchemas), router perintah
 ├─ AgentCenter.tsx (ledger + context hub)     ├─ core/context-intel.ts  ← follow-up handler
 ├─ core3d/ (Three.js engine, shaders,         ├─ core/orchestrator.ts   ← ledger, verifikasi, loop guard, compress
 │   quality tiers, avatar geometry)           ├─ core/model-router.ts   ← Ollama / Groq free, privasi
 └─ design/ (tokens.css, shell.css)            ├─ core/google-format.ts  ← output Google bahasa alami
                                               ├─ private-workspace.ts   ← jawaban workspace lokal
shared/                                        └─ google-workspace.ts, local-voice.ts, ...
 ├─ contracts.ts (IPC schema, preferences)
 ├─ local-result.ts (envelope localResult / contextAnswer)
 └─ intel/ normalize · context-hub · references · intent · summarize · injection
```

## Alur pesan chat
1. Renderer mengirim `chat` lewat IPC (divalidasi zod).
2. Main: jika panel workspace tidak tampil, hub menandai entri tersembunyi. `planFollowUp()` memeriksa apakah ucapan merujuk konteks.
3. Jika ya → `handleFollowUp()` menyelesaikan referensi ("yang pertama") terhadap item asli di hub, membuka data sebenarnya (mis. Gmail by id), atau bertanya ke model lokal dengan tool `context_list/context_read/context_item`. Hasil dikirim sebagai `contextAnswer` (panel tetap tampil, tidak menimpa laporan).
4. Jika tidak → router perintah lama / agent. Hasil tool dicatat ke hub dengan provenance & privasi.
5. Model lokal tidak siap → mode tanpa AI deterministik dengan alasan spesifik (bukan pesan generik "Ollama belum siap").

## Prinsip
- Data privat (email, dokumen, layar) hanya diproses lokal; router menolak engine cloud untuk konteks privat.
- Tool mutasi butuh konfirmasi in-app; ledger mencatat state sebenarnya; klaim yang tidak didukung ledger ditandai.
- Renderer 3D hanya menganimasikan state nyata (state asisten, event langkah, amplitudo audio nyata).
