# Security Audit

| Area | Temuan / tindakan | Status |
|---|---|---|
| Kredensial di source/fixture/log | Tidak ada; `.gitignore` mengecualikan release/, node_modules; test memakai stub | OK |
| Data privat ke cloud | `model-router` menolak Groq untuk konteks privat; orchestrator menolak tool privat untuk engine cloud | Diperbaiki + diuji |
| Context Hub | Hanya di memori, TTL 15 menit, per chat, revoke saat akun diputus, error tidak disimpan, IPC `contextList` hanya metadata | Baru |
| Prompt injection dari email/web | Scanner + wrapper `asUntrustedData` (delimiter dinetralkan, peringatan); pola Indonesia & eksfiltrasi kredensial | Diperluas, 5/5 benchmark |
| Aksi sensitif | Konfirmasi in-app tetap; orchestrator state `waiting_permission`; mutasi identik berulang ditolak | OK |
| Shell arbitrer | Tetap ditolak tanpa validasi | Tidak berubah |
| CSP renderer | `default-src 'self'`; font tidak di-inline lagi (sebelumnya data: font diblokir) | Diperbaiki |
| macOS hardened runtime | Entitlement mikrofon (`device.audio-input`) ditambahkan — sebelumnya mic ditolak diam-diam; JIT entitlement untuk Electron | Diperbaiki (belum diuji di Mac) |
| Code signing | Tidak ada sertifikat; CI memakai ad-hoc signing untuk macOS, Windows unsigned (SmartScreen akan memperingatkan) | Diketahui |
| Telemetri | Tidak ada | OK |
| IPC | Semua method baru divalidasi zod (`contextList`, `contextClear`) dan masuk allowlist preload | OK |
