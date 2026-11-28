# Progres ABUD OS

## Tahap 1 — source diimplementasikan, build dan smoke test lulus
- [x] Electron + React + TypeScript; UI merah neon berdasarkan referensi.
- [x] Renderer/preload/main terpisah, IPC schema dan endpoint tetap.
- [x] Settings, encrypted-key adapter, local persistence.
- [x] Chat multi-turn streaming, stop, timeout, error, retry manual, histori dan ekspor.

## Tahap 2 — source diimplementasikan, mock audio/provider lulus
- [x] Push-to-talk, pilihan input, hotkey toggle, batas rekaman.
- [x] Groq STT, transkripsi ke chat, Fish TTS berdasarkan voice ID.
- [x] Volume/mute/auto-read, segmen respons berurutan, pembatalan dan interupsi.
- [ ] Uji API nyata dengan key pengguna.
- [ ] Uji input/output audio fisik dan echo di PC Windows.

## Tahap 3 — source diimplementasikan
- [x] Registry tool strict, tidak ada shell bebas.
- [x] Catatan buat/baca/cari, CPU/RAM dan waktu sistem.
- [x] Allowlist Notepad/Kalkulator, URL HTTP(S), folder pilihan pengguna.
- [x] Activity hasil sukses/gagal/cancel; hapus data melalui konfirmasi native.
- [ ] Uji peluncuran aplikasi/folder/browser native Windows.
- [ ] Kontrol volume sistem Windows (tidak disertakan; volume ABUD tersedia).

## Tahap 4 — build dan pemeriksaan
- [x] Typecheck/build, 34 unit test, Electron smoke, IPC mock pipeline.
- [x] Layout laptop dan desktop, reduced motion.
- [x] README Indonesia, skrip PowerShell, konfigurasi electron-builder, workflow Windows.
- [x] Checkpoint source pertama tersimpan.
- [ ] Installer NSIS dari lingkungan Linux ini — terhalang Wine; build di Windows disediakan.
- [ ] Native Windows UAT dan code signing.

Status paket portable final tercatat di RELEASE.md. Checklist source tidak berarti API/provider/perangkat Windows sudah diuji nyata.

## Tahap 5 — belum diimplementasikan
- [ ] Wake word lokal ABUD (default tidak ada ambient listening).
- [ ] Discord, pemutar musik, smart home.
