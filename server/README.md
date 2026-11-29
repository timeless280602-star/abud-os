# ABUD Server (opsional)

Backend Python untuk ABUD. Aplikasi desktop **tetap jalan penuh tanpa server ini**: chat tetap lewat
9Router/Groq, memori tetap lokal. Kalau server ini hidup, ABUD dapat tambahan:

| Lapisan | Isi | Endpoint |
|---|---|---|
| API | FastAPI, kompatibel OpenAI, wajib token | `/v1/chat/completions`, `/v1/embeddings`, `/v1/models`, `/v1/status` |
| Vector DB | PostgreSQL + pgvector (HNSW, cosine), dipisah per namespace | `/v1/memory/upsert`, `/search`, `/delete`, `/{ns}/count` |
| Inferensi | vLLM (GPU) → transformers (dalam proses) → 9Router, pindah otomatis selama belum ada teks terkirim | `/v1/chat/completions` (model `abud-local`) |
| Orkestrasi | LangChain core: model ABUD + retriever pgvector + rantai RAG dengan sumber | `/v1/rag` |
| Model hub | Katalog model yang muat di hardware-mu, cache Hugging Face, unduh di latar (safetensors saja) | `/v1/hub/catalog`, `/local`, `/pull`, `/jobs/{id}` |
| Cache | Redis: embedding dan jawaban deterministik (`temperature: 0`, tanpa tools) | otomatis |

Semua komponen punya cadangan: tanpa `ABUD_DATABASE_URL` memori vektor di RAM, tanpa Redis cache di
RAM, tanpa vLLM langsung ke backend berikutnya.

## Di mana menjalankannya

| Mesin | Saran |
|---|---|
| **PC Windows, RTX 3060 Ti 8 GB** | Terbaik. Docker Desktop + WSL2, profil `gpu` (vLLM + Qwen3-4B-AWQ). |
| **VPS** | Tanpa GPU: matikan vLLM, pakai 9Router sebagai upstream dan embedding `hash` atau `transformers` (e5-small, CPU). Wajib HTTPS (lihat bawah). |
| **MacBook Air 2015 (Monterey, Intel, 8 GB)** | Jangan jalankan server di sini. vLLM tidak mendukung macOS Intel dan RAM 8 GB tidak cukup. Di Mac cukup isi URL server PC/VPS di Settings ABUD. |

## Mulai cepat di PC (Windows + RTX 3060 Ti)

1. Pasang Docker Desktop, aktifkan WSL2 dan "Use the WSL 2 based engine". Driver NVIDIA terbaru sudah cukup untuk GPU di WSL2.
2. Di folder ini:
   ```powershell
   copy .env.example .env
   notepad .env        # isi POSTGRES_PASSWORD dan ABUD_VLLM_KEY (bebas, panjang)
   docker compose --profile gpu up -d
   docker compose exec abud-server abud-server --print-token
   ```
   Unduhan model pertama kali sekitar 3 GB; lihat progres dengan `docker compose logs -f vllm`.
3. Di ABUD → Settings → AI:
   - centang **ABUD Server**, URL `http://127.0.0.1:8765`, tempel token;
   - supaya model lokal di GPU jadi otak chat: centang **9Router**, URL `http://127.0.0.1:8765/v1`,
     model `abud-local`, API key = token yang sama. Kalau 9Router aslinya mau tetap jadi cadangan, isi
     `ABUD_UPSTREAM_URL=http://host.docker.internal:20128/v1` dan key-nya di `.env`.

Tanpa GPU / tanpa vLLM: `docker compose up -d` (tanpa `--profile gpu`) dan kosongkan `ABUD_VLLM_URL=` di `.env`.

## Di VPS

Jalankan sama seperti di atas tanpa profil `gpu`. Jangan buka port 8765 ke internet dengan http biasa:
ABUD menolak alamat internet tanpa `https://`. Pilihan yang aman dan gratis:
- **Tailscale** (paling mudah): isi `ABUD_PUBLISH=<IP Tailscale VPS>`; ABUD menerima `http://100.x.y.z:8765`.
- **Caddy** sebagai reverse proxy HTTPS di depan `127.0.0.1:8765`.

Belum ada yang dipasang ke VPS-mu; itu langkahmu sendiri.

## Tanpa Docker (pengembangan)

```bash
cd server
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -e ".[test]"                          # + ".[transformers]" untuk model di dalam proses
abud-server --print-token
abud-server                                       # http://127.0.0.1:8765, dokumentasi API di /docs
```

## Variabel penting (`.env`)

| Variabel | Default | Arti |
|---|---|---|
| `ABUD_SERVER_TOKEN` | dibuat otomatis | Token Bearer untuk semua `/v1/*`. |
| `ABUD_CHAT_ORDER` | `vllm,transformers,upstream` | Urutan backend inferensi. |
| `ABUD_VLLM_URL` / `ABUD_VLLM_MODEL` | `http://vllm:8000/v1` / `Qwen/Qwen3-4B-AWQ` | Server `vllm serve`. |
| `ABUD_TRANSFORMERS_MODEL` | kosong (mati) | Model kecil di dalam proses, mis. `Qwen/Qwen2.5-1.5B-Instruct`. |
| `ABUD_UPSTREAM_URL` / `_KEY` / `_MODEL` | kosong / – / `Abud-Combo` | 9Router-mu sebagai cadangan terakhir. |
| `ABUD_EMBED_BACKEND` | `hash` | `hash` (tanpa model), `transformers` (e5-small), `openai` (vLLM `--runner pooling`). |
| `ABUD_VECTOR_TABLE` | `abud_memory` | Ganti tabel kalau mengganti model embedding (dimensi berbeda). |

## Tes

```bash
cd server && python -m pytest -q                       # unit + glue
ABUD_TEST_DATABASE_URL=postgresql://... ABUD_TEST_REDIS_URL=redis://... python -m pytest -q   # + pgvector & Redis asli
cd .. && ABUD_SERVER_PYTHON=server/.venv/bin/python xvfb-run -a npm run test:abud-server       # Electron ↔ server
```

Lisensi komponen: `third-party/abud-server/NOTICE.md`. Arsitektur: `docs/final/ABUD_SERVER.md`.
