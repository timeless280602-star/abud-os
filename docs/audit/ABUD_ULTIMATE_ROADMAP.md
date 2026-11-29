# ABUD — Ultimate Roadmap (dari kondisi aktual `1.0.0-rc.1` @ `ceb91a1`)

Tidak ada nomor versi baru ditetapkan di sini. Rilis mengikuti sistem existing (`package.json` + CI tag `v*`). Kompleksitas: S (≤1 hari kerja agent), M (2–4), L (5–10), XL (>10). Tidak ada persentase progres tanpa dasar; progres diukur dengan acceptance criteria yang lulus.

Prinsip: setiap tahap mempertimbangkan Windows **dan** macOS sejak desain (lihat [ABUD_CROSS_PLATFORM_ROADMAP.md](ABUD_CROSS_PLATFORM_ROADMAP.md)).

## PRIORITY 0 — Critical Foundation
| # | Tahap | Tujuan & alasan | Dependency | Existing | Baru | Kompl. | Risiko | Acceptance criteria | Tes | Biaya | Dampak performa | Dampak kompetitif |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P0.1 | Suara Fish pasca 30 Nov | Free model berakhir (H-1) | — | `free-voice.ts`, Settings | indikator model aktif, status 402/404 | S | salah tafsir kebijakan Fish | Profil yang dipilih = model di request; error tampil sebagai status; tidak ada fallback berbayar | unit + manual Scenario 2 | 0 (Drama 3 = kredit bara, opt-in) | — | trust |
| P0.2 | Dependency dokumen | Bug H-2 | — | `skill-bootstrap.ts`, `requirements-documents.txt` | health check baca .docx/.pdf | S | versi pip | Instalasi bersih bisa membaca .docx/.pptx/.xlsx/.pdf | skills.test di env bersih | 0 | — | kualitas |
| P0.3 | Backup + updater aman | H-3 | P0.2 | `store.ts` atomic write | backup berotasi, electron-updater + manifest SHA-256 dari GitHub Releases, rollback | M | rilis publik di repo publik | Update tidak menghapus data; update gagal → versi lama + data utuh | staging dengan salinan data, simulasi gagal | 0 (GitHub Releases) | kecil | tinggi |
| P0.4 | Platform Adapter Layer v1 + adapter macOS dasar | Paritas inti | — | 40 cek `process.platform` | `platform/` interface + win/mac/linux | L | regresi Windows | Semua fitur Windows tetap lulus; Mac: screenshot, jendela aktif, ketik, alarm, izin | vitest + CI macOS + smoke | 0 | netral | tinggi |
| P0.5 | Perbaiki smoke usang | Cakupan regresi | — | `skills-smoke`, `smoke.mjs` | — | S | — | 12/12 smoke PASS | xvfb | 0 | — | — |
| P0.6 | Stabilitas suara | Barge-in & device recovery | hardware bara | `voice-session.ts` | `devicechange`, ukur echo | M | butuh hardware | barge-in < 1 dtk, mic dicabut → pulih | Scenario 1 | 0 | kecil | tinggi |

## PRIORITY 1 — Core Intelligence
| # | Tahap | Tujuan | Dependency | Existing | Baru | Kompl. | Risiko | Acceptance |
|---|---|---|---|---|---|---|---|---|
| P1.1 | CORTEX router tunggal | satu kebijakan model: tugas, latensi, biaya, privasi, VRAM/unified memory | P0.4 | 3 router + resource | `core/cortex.ts` | M | perubahan perilaku | keputusan router dapat dijelaskan di UI; tes tabel keputusan |
| P1.2 | Intent → tool selection | kurangi ketergantungan regex | P1.1 | `intent.ts`, `semantic-intent.ts`, tool-calling | klasifier lokal (embedding) + fallback regex | L | latensi | eval naik tanpa turun di 77 kasus lama; +50 kasus baru frasa bebas |
| P1.3 | Memory Core | SQLite + FTS5 + vektor lokal, ekspor/impor terenkripsi | P0.3 | memory modules | `memory/` | L | migrasi data | tidak ada data hilang; recall@5 terukur |
| P1.4 | Workspace + checkpoint | "lanjutkan proyek kemarin" | P1.3 | handoff, task-queue | `workspace/` | M | — | Scenario 19 lulus |
| P1.5 | Task engine Plan→Execute→Observe→Verify→Recover→Report | otonomi terbatas | GUARDIAN (P2.0) | task-queue, orchestrator | `tasks/engine.ts` | XL | aksi salah | Scenario 14 + 20; setiap langkah tercatat Black Box |
| P1.6 | Streaming STT/TTS | latensi suara | P0.6 | providers, voice | streaming player | M | — | waktu ke suara pertama turun (diukur) |

## PRIORITY 2 — Competitive Features
P2.0 **GUARDIAN** (level 0–4, approval center, Shadow Run, Black Box) — M/L · P2.1 Vision lanjutan (OCR native per OS, masking) — M · P2.2 Deep research multi-sumber + kontradiksi — M · P2.3 Meeting: audio sistem macOS (ScreenCaptureKit), diarization lokal — L · P2.4 Approval & tugas dari iPhone — M · P2.5 Skills manifest v2 (OS/arch/izin/health) — M · P2.6 Dokumen profesional (template, verifikasi buka file) — S.

## PRIORITY 3 — Exclusive Innovation
Urutan sesuai [ABUD_EXCLUSIVE_INNOVATION.md](ABUD_EXCLUSIVE_INNOVATION.md): GUARDIAN → WORKSPACE/MEMORY CORE → CORTEX → TASK FORCE/COMMAND REPLAY → SENTINEL/PULSE → NEXUS relay (butuh keputusan VPS C-03) → FORGE.

## PRIORITY 4 — Ultimate Product Experience
Menu bar & mini mode, onboarding izin macOS, approval center UI, avatar refinement berbasis event nyata, code signing (keputusan biaya bara), notarisasi, marketplace, dokumentasi, mobile, uji ketahanan jangka panjang.

## Keputusan yang butuh bara
- Biaya Apple Developer Program untuk notarisasi (US$99/tahun menurut Apple; belum diverifikasi ulang) dan sertifikat code signing Windows.
- Relay VPS (C-03).
- Kapan memakai kredit Fish Drama 3 vs suara lokal setelah model gratis berakhir.
