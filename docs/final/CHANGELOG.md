# Changelog

## 1.0.0 (build final, 2026-11-28)
### Ditambahkan
- Unified Context Intelligence: Context Hub per percakapan, resolver referensi, planner follow-up Indonesia informal ("bacain yang pertama", "ringkas dong", "simpan ke docs").
- Universal Agent Orchestrator (ledger state, verifikasi, loop guard, kompresi) — diadaptasi dari OpenJarvis (Apache-2.0).
- Adaptive model router (Ollama + Groq free, privasi dijaga).
- Injection scanner Indonesia/Inggris.
- 3D Intelligence Core + avatar holografik maskulin, Agent Center, kategori pengaturan Tampilan, mode diagnostik.
- Benchmark konteks deterministik (`npm run bench:context`).
- CI Windows & macOS (x64 + arm64 native), entitlements macOS.
### Diperbaiki
- Error Ollama tidak lagi menimpa laporan email/workspace.
- Pesan kegagalan spesifik, bukan selalu "Ollama belum siap".
- macOS: mikrofon ditolak di hardened runtime (entitlement ditambahkan).
- macOS: `say` memakai voice Indonesia.
- Output Google dalam bahasa alami, JSON mentah hanya di mode diagnostik.
- Font diblokir CSP.
### Diubah
- Redesign total UI black-crimson; nama installer sesuai direktif.
