# ABUD — Cross-Platform Build Guide (kondisi aktual + rencana)

## 1. Prasyarat
- Node 22 (CI memakai 22; MCP server-filesystem/memory meminta ≥24 tetapi berjalan dengan peringatan EBADENGINE).
- Python 3.10+ untuk helper dokumen/STT (`python/requirements-documents.txt`, `requirements-wake.txt`).
- Windows: build NSIS di Windows (Wine gagal untuk NSIS, lihat `EVIDENCE/build-windows-nsis-FAILED-wine.log`).
- macOS: build di runner Mac native per arsitektur.

## 2. Perintah existing (`package.json`)
| Target | Perintah | Output |
|---|---|---|
| Windows x64 NSIS + portable | `npm run dist:win` | `release/ABUD-OS-Setup-x64.exe`, `ABUD-OS-Portable-x64.exe` (setelah `rename:installers`) |
| Windows portable saja | `npm run dist:portable` | |
| macOS arm64 + x64 | `npm run dist:mac` (atau `dist:mac:arm64` / `dist:mac:x64`) | `ABUD-OS-macOS-<arch>.dmg` |
| Linux dir | `npm run pack:linux` | `release/linux-unpacked` |
| Typecheck/test/build | `npm run typecheck`, `npm test`, `npm run build` | |

## 3. CI GitHub (existing)
- `.github/workflows/windows.yml` — `workflow_dispatch`/tag; NSIS + portable; artefak di run (tidak dipublish).
- `.github/workflows/macos.yml` — matrix `macos-15` (arm64) dan `macos-15-intel` (x64): `npm ci` → `npm test` → `test:workspace-context` → build → DMG → ad-hoc codesign `--options runtime` dengan entitlement → `codesign --verify` → launch smoke 25 detik → SHA-256 → artefak. `CSC_IDENTITY_AUTO_DISCOVERY=false`.
- Hasil terakhir pada `ceb91a1`: keduanya **success** (29 Nov 2026 02:00–02:05 UTC).

## 4. Celah build/distribusi
| Item | Windows | macOS |
|---|---|---|
| Installer | NSIS + portable ✔ | DMG ✔ |
| ZIP / APP bundle terpisah | — | ZIP belum (dibutuhkan updater mac) |
| MSI / PKG | — | — (tidak diperlukan sekarang) |
| ARM64 | Windows ARM64 belum (electron-builder mendukung `--arm64`; perlu uji Python wheels) | arm64 native ✔ |
| Universal binary | — | belum; dua DMG terpisah lebih kecil dan cukup |
| Code signing | tidak ada | ad-hoc saja |
| Notarisasi | — | tidak ada (butuh Apple Developer Program — keputusan bara) |
| Updater | tidak ada | tidak ada |
| Checksum | `SHA256SUMS.txt` manual/CI | CI ✔ |
| Bundling Python | tidak; pengguna/bootstrap memasang | sama |

## 5. Rencana (setelah ACC)
1. Tambah target `zip` untuk mac dan `latest*.yml` (electron-builder) agar `electron-updater` bisa dipakai; publish **draft** release hanya dengan izin.
2. Job CI `release-verify`: unduh artefak, cek SHA-256, jalankan smoke.
3. Opsional: Windows ARM64 setelah wheel Python diverifikasi.
4. Signing/notarisasi hanya setelah bara memutuskan biaya sertifikat.
