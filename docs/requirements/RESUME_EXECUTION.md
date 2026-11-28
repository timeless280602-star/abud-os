# Resume Execution

Jika sesi terputus, lanjutkan dari sini.

1. Baca `EXECUTION_STATE.json` untuk fase dan langkah berikut.
2. Baca `AUTHORIZATION_REGISTRY.md` untuk izin yang sudah diputuskan. Jangan mengerjakan izin berstatus Menunggu/Ditunda/Tolak.
3. Jalankan `npx vitest run` dan `npx tsc --noEmit` untuk memastikan baseline hijau.
4. Ambil paket kerja berikut dari `IMPLEMENTATION_ROADMAP.md`.
5. Setelah setiap paket: tes, commit, push, regenerasi registri dengan `scripts/requirements/gen.py` lalu `docs.py` (butuh `raw_reqs.json` dari folder proyek, tidak ada di repo), perbarui `EXECUTION_STATE.json`.
6. Teks lengkap direktif tidak disimpan di repo publik; salinannya ada di folder proyek ABUD-OS-FINAL/DIRECTIVES.
