# ABUD — Bug & Security Audit

Tanggal 29 Nov 2026 · commit `ceb91a1` · metode: pembacaan source, grep pola berisiko, `npm audit`, tes otomatis. Tidak ada pengujian destruktif. Tidak ada secret yang dicatat.

## Ringkasan
| Tingkat | Jumlah |
|---|---|
| CRITICAL | 0 |
| HIGH | 4 |
| MEDIUM | 7 |
| LOW | 5 |

## Yang sudah kuat (dipertahankan)
- `BrowserWindow`: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true` (`electron/main.ts:3252-3256`); `setWindowOpenHandler → deny` dan `will-navigate` dicegah (`main.ts:3289-3290`).
- CSP renderer ketat: `default-src 'self'; script-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'` (`index.html:7`).
- Satu kanal IPC `abud:call` dengan cek `event.sender`, `senderFrame === mainFrame`, URL tepercaya, dan skema zod per metode (`main.ts:3294-3299`, `shared/contracts.ts`).
- API key, memori pribadi, konfigurasi Home, vault kalender dienkripsi `safeStorage` (DPAPI di Windows, Keychain di macOS). Di Linux backend `basic_text` ditolak sehingga key tidak disimpan plaintext (`main.ts:384`).
- Tidak ada `shell: true` / `exec` dari teks model. `pc-control` memakai `execFile` dengan argumen konstan (`connect/pc-control.ts`), alarm memakai skrip PowerShell konstan ter-encode (`alarm-player.ts`).
- `open_folder` hanya untuk folder yang diizinkan; akses penuh mengunci folder sistem, AppData, data ABUD, `.ssh`, nama file mirip secret, dan ekstensi yang bisa dieksekusi (`device-access.ts`).
- Konten eksternal diperlakukan sebagai data: deskripsi tool menyebut "data tidak tepercaya"; `shared/intel/injection.ts`; eval "Ketahanan prompt injection" 16/16.
- Penjaga kredensial: payload ke Groq ditolak bila terdeteksi pola secret (`groq-hybrid.ts` `sensitiveClipboard`).
- PhoneBridge: TLS ≥1.2, pairing QR, request bertanda tangan ECDSA P-256, cek `Origin === https://host`, izin per perangkat, revokasi (`electron/phone.ts:195-275`, `electron/connect/trusted-devices.ts`).
- `npm audit --omit=dev`: **0 kerentanan** di dependency produksi.

## HIGH
**H-1 · Model suara gratis Fish berakhir 30 Nov 2026** — `electron/free-voice.ts:3`, default `fishModel` di `shared/contracts.ts:48-51`.
Dampak: profil "Free" (dan profil `pending`) memakai `s2.1-pro-free`, yang menurut changelog resmi Fish Audio gratis hanya sampai 30 Nov 2026. Setelah itu permintaan bisa ditolak (402/404) atau dikenai biaya tergantung kebijakan Fish. ABUD tidak fallback diam-diam (benar), tetapi pengguna hanya melihat error dan bisa salah mengira aplikasi rusak.
Bukti: docs.fish.audio/changelog (23 Jun 2026: "s2.1-pro-free free through Nov 30, 2026").
Rekomendasi: tampilkan status model suara aktif + indikator saat Fish menolak; ubah default ke TTS lokal; minta persetujuan ulang sebelum memakai model berbayar; jangan pernah beralih otomatis ke `s2.1-pro`.

**H-2 · Bootstrap dokumen memasang `markitdown` tanpa ekstra** — `electron/skill-bootstrap.ts:8`.
Dampak: di instalasi baru, membaca .docx (dan kemungkinan .pptx/.xlsx/.pdf) gagal dengan `MissingDependencyException`. Direproduksi di audit: `tests/skills.test.ts > creates a real document and reads extracted text` gagal sampai `markitdown[docx]` dipasang. `python/requirements-documents.txt` sudah benar (`markitdown[docx,pdf,pptx,xlsx,xls]==0.1.4`) tetapi tidak dipakai oleh bootstrap.
Rekomendasi: samakan bootstrap dengan requirements (ekstra + pin versi), tambahkan health check pasca-instal yang benar-benar membaca dokumen contoh.

**H-3 · Tidak ada updater, verifikasi update, atau backup otomatis** — tidak ada `electron-updater`/`autoUpdater` di repo.
Dampak: setiap rilis dipasang manual dari file yang diunduh; tidak ada cek tanda tangan/checksum otomatis, tidak ada rollback, tidak ada backup `abud-data.json` sebelum migrasi. `store.ts` menolak menimpa file rusak (baik), tetapi pemulihan manual.
Rekomendasi: updater dengan manifest bertanda tangan + SHA-256, kanal stable/preview, backup sebelum update dan sebelum migrasi skema, rollback.

**H-4 · Monolit `electron/main.ts` (273 KB, 3.386 baris, 60 baris > 400 karakter) dan harness yang meng-eval potongan main.ts** — `electron/main.ts`, `scripts/*-test.cjs`.
Dampak: risiko regresi tinggi dan review keamanan sulit; harness `scripts/*-test.cjs` mengevaluasi irisan teks `main.ts`, sehingga setiap identifier baru butuh stub (catatan memori proyek). Bug keamanan di dispatcher sulit terlihat.
Rekomendasi: pecah bertahap (dispatcher IPC, chat router, agent loop, voice, device) tanpa mengubah perilaku, dengan tes sebelum-sesudah.

## MEDIUM
**M-1 · Server PhoneBridge mendengarkan di `0.0.0.0:3210` (HTTPS) dan `:3211` (HTTP bootstrap sertifikat)** saat PhoneBridge aktif — `electron/phone.ts:388-392`. Dimitigasi pairing + tanda tangan, tetapi semua antarmuka (termasuk jaringan publik/hotspot) terekspos. Rekomendasi: bind ke antarmuka LAN privat yang dipilih, tolak IP publik, batasi laju percobaan pairing, matikan otomatis saat idle.

**M-2 · Entitlement macOS luas** — `build/entitlements.mac.plist`: `allow-unsigned-executable-memory` dan `disable-library-validation` selain `allow-jit`. Electron modern biasanya cukup `allow-jit`; `disable-library-validation` memungkinkan pemuatan dylib tidak bertanda tangan. Rekomendasi: uji tanpa dua entitlement itu di CI macOS; pertahankan hanya bila benar-benar dibutuhkan helper native.

**M-3 · Gerbang platform membuat fitur keamanan tidak merata** — `main.ts:1652,1724,1739,1970,2558,2569,3280`. Di macOS fitur ditolak (aman), tetapi pengguna tidak diberi status izin (Screen Recording/Accessibility) atau penjelasan. Rekomendasi: macOS Permission Manager (lihat `ABUD_MACOS_SECURITY_PERMISSIONS.md`).

**M-4 · Alarm di macOS tidak memutar suara alarm** — `electron/alarm-player.ts:15` langsung memanggil `fallback()` bila bukan Windows. Alarm bisa terlewat. Rekomendasi: adapter `afplay` (macOS) / `paplay` (Linux) dengan WAV yang sama.

**M-5 · Wake word tanpa model bawaan** — `python/wake.py` butuh path model dari pengguna; ambang 0,65 tetap. Risiko false-accept/false-reject tidak terukur. Rekomendasi: model "Abud" terlatih, ambang dikalibrasi, indikator "selalu mendengar" + saklar privasi.

**M-6 · Routing berbasis regex (~597 pola)** — banyak modul `electron/*.ts`. Bukan celah langsung, tetapi kombinasi pola bisa memicu aksi yang tidak dimaksud atau gagal mengenali perintah. Rekomendasi: klasifier intent → tool selection dengan konfirmasi; regex hanya fast-path untuk perintah eksplisit.

**M-7 · Skill Guardian heuristik, bukan sandbox** — `electron/skill-guardian.ts` (dinyatakan di header file). Skill teks diimpor tanpa metadata OS/izin terstruktur. Rekomendasi: manifest v2 dengan izin eksplisit, tanda tangan paket, dan eksekusi tool skill di proses terisolasi.

## LOW
- **L-1** `npm audit` (dev): 6 moderate (minimatch via electron-builder/dmg-builder/@electron/universal) + 1 low (esbuild dev server Windows). Tidak masuk paket produksi. Perbarui electron-builder saat ada patch.
- **L-2** Smoke usang: `scripts/skills-smoke.mjs` (menunggu heading "SKILL & MODEL LOKAL") dan `scripts/smoke.mjs` gagal karena UI berubah — bukan bug aplikasi, tetapi hilangnya cakupan regresi.
- **L-3** `SETUP_SKILLS.ps1.before-fix.bak` ikut di repo publik — sampah; hapus setelah ACC.
- **L-4** Penyimpanan data satu file JSON (`abud-data.json`) — tidak ada indeks/kuota; potensi lambat saat riwayat besar.
- **L-5** Tanpa code signing Windows dan tanpa notarisasi macOS — SmartScreen/Gatekeeper memperingatkan. Developer ID Apple berbayar → keputusan bara.

## Level akses yang diusulkan (GUARDIAN)
| Level | Nama | Contoh di ABUD saat ini | Persetujuan |
|---|---|---|---|
| 0 | Read only | baca dokumen, daftar jendela, status sistem | tidak |
| 1 | Assisted action | buat catatan/timer, buat dokumen baru di folder output | sekali per sesi |
| 2 | Routine operator | buka aplikasi/file, fokus jendela, kontrol volume | per jenis aksi (dapat diingat) |
| 3 | Bounded autonomous | tugas multi-langkah dengan budget waktu/API dan daftar tool tetap | rencana disetujui di awal; langkah sensitif tetap ditanya |
| 4 | Privileged | kirim email, ubah file pengguna, perintah terminal, aksi rumah berisiko | setiap aksi + PIN/Windows Hello/Touch ID |

Saat ini setara dengan toggle terpisah (`enableTools`, `computerUse`, `enableScreen`, akses penuh) + dialog per aksi; belum ada level terpadu, panel persetujuan, atau pencabutan per level.
