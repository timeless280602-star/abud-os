# Audit jalur respons ABUD (2026-11-29, V1.0 RC3)

Cakupan: semua jalur dari ucapan pemilik sampai jawaban tampil/diucapkan: dialog V3 (Groq/9Router tanpa tool),
jalur cloud utama (delegasi `local_task`), loop agent lokal (Ollama + tool), HP/PhoneBridge, provider stream
(9Router, Groq, Ollama/Jan), bahasa, dan konteks multi-turn.

## Bug yang ditemukan dan ditutup

| # | Jalur | Gejala bagi pemilik | Penyebab | Perbaikan |
|---|---|---|---|---|
| 1 | Provider stream | Jawaban utuh hilang, muncul "stream terputus" | Server OpenAI-compatible (9Router/proxy) menutup stream setelah `finish_reason` tanpa `[DONE]` | Stream yang sudah punya `finish_reason` dianggap selesai |
| 2 | Provider stream | Error mentah `SyntaxError: Unexpected token` | Satu frame SSE rusak menggagalkan seluruh jawaban | Hingga 3 frame rusak dilewati; lebih dari itu pesan jelas "stream rusak" |
| 3 | Provider stream | "Chat: stream gagal", tidak pindah ke Groq | Error 429/503 di dalam stream HTTP 200 tidak dikenali sebagai error provider | Jadi `ProviderError` dengan status, sehingga fallback + cooldown jalan |
| 4 | Provider stream | "stream terputus" pada proxy yang mengabaikan `stream:true` | Respons JSON biasa dibaca sebagai SSE | `application/json` dibaca sebagai satu `message` |
| 5 | Tool calling | "Terlalu banyak tindakan" | Tool call tanpa `index` (gaya Gemini/OpenRouter) | Posisi di frame dipakai sebagai index |
| 6 | Tool calling | Tool gagal tanpa alasan | `id` kosong, `id` diulang tiap chunk, argumen berupa objek | id dibuat bila kosong, tidak digandakan, objek di-stringify |
| 7 | Tool calling | Tool tanpa argumen selalu gagal | `JSON.parse("")` untuk `current_time` dsb. | `parseToolArgs`: "", null, fenced JSON, JSON ganda |
| 8 | Jawaban | Reasoning `<think>…</think>` tampil dan dibacakan | Model reasoning di balik 9Router/Ollama | Filter stream + final, termasuk tag terpotong antar chunk |
| 9 | Jawaban | "Tindakan selesai (N), tapi model tidak menulis ringkasan" (kelas bug "Hasil tool: 0") | Model diam setelah tool | Ringkasan deterministik dari hasil tool yang sebenarnya |
| 10 | Dialog/riset | "Gue belum bisa menanggapi…" untuk jawaban panjang | Jawaban terpotong batas token ditolak, tanpa retry | Retry sekali dengan budget 4096, lalu jawaban parsial dipotong di akhir kalimat + petunjuk "lanjutkan" |
| 11 | Cloud utama | Jawaban kosong dari gpt-oss | Budget kecil habis untuk reasoning | Retry dengan budget lebih besar untuk semua jenis turn |
| 12 | Cloud utama (Mac tanpa Ollama) | "Groq meminta kemampuan lokal… Fallback Ollama nonaktif" | Model memanggil `local_task`, padahal tidak ada AI lokal | Bila AI lokal tidak siap, ditanya ulang tanpa tool dan dijawab langsung dengan jujur |
| 13 | Dialog V3 | ABUD menyuruh "ucapkan: buka …" alih-alih menjalankan | Prompt menyuruh menyebut perintah | Bila agent lokal siap: model mengeluarkan `{"action":"run"}` dan permintaan diteruskan ke jalur tool; jawaban yang tetap menyuruh mengucapkan perintah juga diteruskan |
| 14 | Bahasa | Obrolan Inggris/Arab berubah ke Indonesia di balasan pendek ("ok", "2 jam") | Bahasa hanya dideteksi dari satu ucapan | Bahasa mengikuti giliran pemilik sebelumnya di chat yang sama |
| 15 | Bahasa | "terjemahkan ke bahasa Arab: …" dijawab penuh dalam bahasa Arab | Permintaan terjemahan dianggap pilihan bahasa | Pertanyaan terjemahan tetap Indonesia; Cina/Jepang/Korea/Rusia dll. dijawab dalam bahasanya |
| 16 | Bahasa | Pesan gagal berbahasa Indonesia untuk penanya Inggris/Arab | Teks tetap | `failureLine` mengikuti bahasa pemilik |
| 17 | HP | Teks "ABUD_LOCAL_RESULT_V1" tampil dan dibacakan di HP | Amplop renderer desktop dikirim apa adanya | Jawaban ke HP selalu teks biasa |
| 18 | HP + Mac bersamaan | Setiap pesan HP ditolak "Mulai percakapan baru di HP" | Hanya satu chat remote global; perangkat kedua menimpanya; restart ABUD juga | Hingga 8 chat remote aktif; id lama setelah restart dilanjutkan ke chat remote baru (bukan chat desktop) |
| 19 | Loop lokal | Jawaban berhenti di tengah kalimat tanpa keterangan | `finish_reason: length` diabaikan | Ditambah petunjuk "lanjutkan" |

## Tes regresi

- `tests/response-fuzz.test.ts` (196 kasus): matriks 9Router × Groq 11×11 (ok, 429, 500, mati, kosong,
  terpotong pendek/panjang, stream rusak, tool call, amplop palsu, error di stream) untuk `attempt` dan `research`,
  bentuk stream rusak, argumen tool, `<think>`, jawaban parsial, bahasa (Inggris, Arab huruf Arab/latin,
  Cina, Rusia, Jepang, terjemahan, multi-turn), handoff aksi, deflection, amplop HP, prompt injection.
- `npm run eval`: kategori baru "Ketahanan respons" (18 kalimat parafrase, bukan salinan unit test).
- Lulus: vitest 742/743 (satu gagal lama: `skills.test.ts` butuh `markitdown` terpasang), `npm run test:router`,
  `test:memory`, `test:assistant` (Electron + mock). `test:phone` gagal sama seperti di main (selector UI HP lama).

## Belum diuji di perangkat nyata

9Router asli, Groq dengan kunci asli, model reasoning nyata yang mengeluarkan `<think>`, HP + Mac bersamaan,
dan Mac tanpa Ollama dengan permintaan aksi.
