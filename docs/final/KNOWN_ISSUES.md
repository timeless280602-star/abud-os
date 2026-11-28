# Known Issues

1. **Setup NSIS Windows belum diuji di PC nyata** — sudah dibangun di CI (86bb18c), pemasangan/uninstall belum diuji.
2. **DMG macOS belum diuji di Mac nyata** — dibangun di CI dan lulus launch smoke test di runner; tanpa notarisasi, Gatekeeper memblokir saat pertama dibuka.
3. **Tidak ada code signing** — Windows SmartScreen & macOS Gatekeeper akan memperingatkan.
4. **Voice Indonesia macOS** — voice id_ID bawaan (Damayanti) perempuan; persona ABUD pria. Jika voice tidak terpasang, fallback ke voice default sistem.
5. **Follow-up planner berbasis aturan** — held-out #2 = 83% benar penuh; contoh gagal: "mana yang paling mendesak". Bila planner tidak yakin, pesan diteruskan ke jalur normal (tidak ada aksi salah), tetapi follow-up mungkin tidak dikenali.
6. **UAT live belum dilakukan** — Gmail, Ollama, Groq, mikrofon diuji dengan mock. Lihat `TEST_RESULTS.md`.
7. **FPS GPU nyata belum diukur** — sandbox hanya software WebGL.
8. **Tanpa mikrofon** aplikasi menampilkan state error saat hands-free aktif di startup (perilaku yang sudah ada sebelumnya).
