# Memori ala Mastra + workflow suspend/resume

Diadaptasi dari Mastra 1.86.0 (Apache-2.0, lihat `third-party/mastra/NOTICE.md`). Bukan dependency npm.

## Yang ditambahkan
| Konsep Mastra | Di ABUD | Tanpa Ollama? |
|---|---|---|
| Working memory (template Markdown, diperbarui model) | `electron/memory/working-memory.ts`, file `working-memory.bin` di folder data (terenkripsi vault OS bila ada) | Ya |
| Semantic recall (topK + messageRange) | `electron/memory/recall.ts`, BM25 + stemming ringan; embedder opsional digabung RRF | Ya |
| Message history + TokenLimiter | `electron/memory/thread-history.ts` | Ya |
| Workflow suspend/resume dengan snapshot | `electron/workflows/engine.ts`, `workflow-runs/` di folder data | Ya |
| Human-in-the-loop di percakapan | `electron/workflows/conversation.ts` (`confirmStep`, `askStep`) | Ya |

## Alur satu giliran chat (cloud: 9Router/Groq)
1. Ada workflow yang menunggu jawaban di chat ini? Jawaban masuk ke sana dulu (misalnya "ya" untuk "yakin hapus semua memori?").
2. Fakta tahan lama di ucapan pengguna ("aku kerja sebagai desainer") langsung masuk profil, tanpa model.
3. System prompt mendapat profil + instruksi update + potongan percakapan lain yang relevan. Recall hanya mengambil giliran yang dulu memang sudah dikirim ke cloud (`cloudChat`), jadi tidak ada data lokal/privat baru yang keluar.
4. Model boleh menulis ulang profil di blok `<working_memory>`; blok itu disimpan lalu dibuang dari jawaban.
5. Jalur Ollama lokal mendapat profil read-only (recall lokalnya tetap yang lama).

Pengaturan → AI: "Profil memori otomatis" dan "Ingat percakapan lain yang relevan" (keduanya default ON).

Perintah: "apa yang kamu ingat tentang aku?", "lupakan soal kopi", "lupakan semua tentang aku" (minta konfirmasi; pertanyaannya tetap menunggu walau ABUD di-restart, kedaluwarsa 15 menit).
Kalau enkripsi OS tidak tersedia, "ingat ya …" tetap tersimpan di profil working memory.

## Tes
- `npx vitest run tests/mastra-memory.test.ts tests/workflow-engine.test.ts`
- `xvfb-run -a npm run test:memory` — Electron asli, 3 kali launch pada profil sementara yang sama, server tiruan 9Router: fakta diingat setelah restart, recall lintas chat masuk prompt, blok memori tidak pernah tampil, konfirmasi "lupakan semua" bertahan setelah restart.
