# ABUD OS — Master Roadmap

## Fase yang selesai di build ini (2026-11-28)
1. Audit ABUD + OpenJarvis, root cause "ABUD tidak bisa membaca workspace sendiri" ditemukan dan diperbaiki.
2. Unified Context Intelligence: Context Hub per percakapan, resolver referensi, planner follow-up Indonesia informal.
3. Universal Agent Orchestrator: ledger tindakan, verifikasi, loop guard, kompresi konteks.
4. Adaptive model routing (Ollama + Groq free tier, konteks privat tidak pernah ke cloud).
5. Injection scanner Indonesia/Inggris.
6. Redesign UI/UX black-crimson, 3D Intelligence Core + avatar holografik maskulin, Agent Center.
7. macOS: entitlements mikrofon/hardened runtime, voice Indonesia, CI native x64 & arm64.
8. Benchmark konteks deterministik dengan held-out set.

## Berikutnya (urutan prioritas)
1. **UAT live di perangkat bara** (Windows): Ollama + mikrofon + Google OAuth, jalankan skenario di `TEST_RESULTS.md` bagian "Belum diverifikasi".
2. Jalankan workflow `macos.yml` di GitHub (butuh izin push) → DMG Intel & Apple Silicon + uji launch native.
3. Setup NSIS via workflow `windows.yml` (sandbox Linux tidak bisa menjalankan wine).
4. Tutup gap parity: konektor Notion/Obsidian/Outlook, kanal Telegram/WhatsApp (opsional, harus lokal & gratis).
5. Perluas held-out benchmark follow-up (target ≥95% pada set baru yang tidak dipakai tuning).
6. Voice Indonesia pria untuk macOS (Damayanti satu-satunya voice id_ID bawaan dan berjenis perempuan).
