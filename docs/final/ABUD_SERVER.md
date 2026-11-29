# ABUD Server: arsitektur

Server Python opsional di `server/` yang menambah lapisan API, vector DB, inferensi, orkestrasi, model hub
dan cache. Panduan pasang: `server/README.md`.

```
ABUD desktop (Electron)                         ABUD Server (FastAPI, token wajib)
 ├─ chat ── slot "9Router" = server/v1 ───────▶ /v1/chat/completions ─▶ ChatRouter
 │                                                  vLLM (GPU, OpenAI API) ─▶ transformers ─▶ 9Router asli
 │                                                  └─ Redis: cache jawaban temperature 0
 ├─ memori lintas chat (recall.ts) ──────────▶ /v1/embeddings ─▶ embedder (hash | e5 | vLLM pooling)
 │   BM25 lokal + embedding server, RRF               └─ Redis: cache embedding
 └─ (API untuk fitur berikutnya) ────────────▶ /v1/memory/* ─▶ PostgreSQL + pgvector (HNSW cosine)
                                                /v1/rag ─▶ LangChain: retriever pgvector → prompt → ChatRouter
                                                /v1/hub/* ─▶ katalog + cache Hugging Face
```

## Keputusan

- **vLLM sebagai layanan terpisah, bukan diimpor.** vLLM hanya untuk Linux + NVIDIA; Windows lewat WSL2.
  Server bicara dengan `vllm serve` lewat API OpenAI, jadi server sendiri jalan di mana saja.
- **transformers di dalam proses hanya untuk model kecil** (0,5–1,5 B) saat vLLM tidak ada. Tool calling
  tidak ditawarkan di jalur ini; ABUD tetap mendapat jawaban teks.
- **Pindah backend hanya sebelum teks pertama.** Sama dengan aturan desktop (`canSwitch`): jawaban tidak
  pernah dicampur dari dua model. Semua backend gagal → HTTP 503, sehingga desktop bisa pindah ke Groq.
- **Cache hanya untuk hal yang aman diulang:** embedding, dan jawaban chat dengan `temperature: 0` tanpa
  tools. Jawaban biasa (mis. "jam berapa sekarang") tidak pernah di-cache.
- **Privasi memori:** desktop hanya mengirim giliran yang memang sudah pernah ke AI cloud (filter
  `cloudChat` di `memoryTurn`) untuk dibuatkan embedding. Pesan lokal, file, layar dan PersonalMemory
  tidak dikirim. Server mati → breaker 60 detik → BM25 seperti biasa.
- **Alamat:** `http://` hanya untuk komputer ini, jaringan rumah, dan Tailscale (100.64/10); internet wajib
  `https://`. Token disimpan di brankas OS, tidak pernah sampai ke renderer.
- **LangSmith dimatikan paksa**; vLLM usage stats dan telemetri Hugging Face juga dimatikan di compose.
- **Redis 8 berlisensi RSAL/SSPL/AGPL** dan dipakai sebagai layanan terpisah tanpa modifikasi. Valkey (BSD)
  bisa dipakai dengan `REDIS_IMAGE=valkey/valkey:8-alpine`.

## Yang sudah diverifikasi (2026-11-29, container cloud)

- `server/tests`: 33 tes. Integrasi dijalankan terhadap PostgreSQL 16 + **pgvector 0.8.7 yang dibangun dari
  source kiriman** dan **Redis 8.12.0 yang dibangun dari source kiriman**.
- `npm run test:abud-server`: Electron asli ↔ `python -m abud_server` asli (pgvector + Redis 8.12), vLLM
  sengaja mati sehingga jatuh ke upstream tiruan; chat desktop lewat server, recall memakai embedding server.
- Vitest seluruh repo dan `tsc --noEmit`.

## Belum diverifikasi (butuh hardware bara)

- vLLM sungguhan dengan Qwen3-4B-AWQ di RTX 3060 Ti (WSL2/Docker), termasuk kecepatan dan tool calling.
- transformers dengan torch dan model asli (di sini hanya tes glue dengan modul tiruan, karena
  huggingface.co dan download.pytorch.org diblokir di container).
- Embedding `transformers` (multilingual-e5-small) dan unduhan model hub dari Hugging Face.
- `docker compose up` (container cloud tidak punya Docker daemon; file compose divalidasi dengan
  `docker compose config`, dan workflow `server.yml` membangun image di GitHub Actions).
