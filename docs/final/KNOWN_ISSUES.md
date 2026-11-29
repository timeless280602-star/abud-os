# Known Issues

1. **Setup NSIS Windows belum diuji di PC nyata** — sudah dibangun di CI (86bb18c), pemasangan/uninstall belum diuji.
2. **DMG macOS belum diuji di Mac nyata** — dibangun di CI dan lulus launch smoke test di runner; tanpa notarisasi, Gatekeeper memblokir saat pertama dibuka.
3. **Tidak ada code signing** — Windows SmartScreen & macOS Gatekeeper akan memperingatkan.
4. **Voice Indonesia macOS** — voice id_ID bawaan (Damayanti) perempuan; persona ABUD pria. Jika voice tidak terpasang, fallback ke voice default sistem.
5. **Follow-up planner berbasis aturan** — held-out #2 = 83% benar penuh; contoh gagal: "mana yang paling mendesak". Bila planner tidak yakin, pesan diteruskan ke jalur normal (tidak ada aksi salah), tetapi follow-up mungkin tidak dikenali.
6. **UAT live belum dilakukan** — Gmail, Ollama, Groq, mikrofon diuji dengan mock. Lihat `TEST_RESULTS.md`.
7. **FPS GPU nyata belum diukur** — sandbox hanya software WebGL.
8. **Tanpa mikrofon** aplikasi menampilkan state error saat hands-free aktif di startup (perilaku yang sudah ada sebelumnya).
9. **Audio sistem rapat di macOS 12 tidak tersedia** — Apple baru menyediakan audio sistem lewat ScreenCaptureKit di macOS 13. Di macOS 12 ABUD menjelaskan ini dan menyarankan mikrofon atau BlackHole. Di macOS 13+ fitur ini belum diuji di Mac nyata.
10. **OCR layar di macOS 12 belum diuji** — lulus di runner macOS 15 (Intel dan Apple Silicon) dan Windows; Vision tersedia sejak 10.15, tetapi MacBook Air 2015 belum mencobanya.
11. **Posisi mode mini di tray nyata belum dicek** — perhitungan posisi teruji (menu bar Mac, taskbar Windows bawah/atas/kiri); ukuran tray yang dilaporkan sistem bisa berbeda.
12. **Dialog dari mode mini di Windows** — saat jendela utama tersembunyi, dialog konfirmasi menempel ke mode mini. Teruji di Linux; perilaku jendela modal di Windows/macOS belum dicek manusia.
13. **Uji ketahanan hanya dengan model tiruan** — `npm run test:soak` mengulang chat, izin Guardian, mode mini dan Emergency Stop; tidak menggantikan pemakaian berjam-jam dengan model dan suara nyata.
