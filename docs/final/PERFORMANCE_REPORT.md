# Performance Report

| Item | Nilai |
|---|---|
| Bundle renderer | `index` 495 KB (153 KB gzip) + `three` 470 KB (118 KB gzip) terpisah |
| CSS | 60 KB |
| Font | 16 file woff2 lokal (subset), tanpa CDN |
| Build (`tsc + vite + esbuild`) | ±4 detik di sandbox |
| Heap JS renderer setelah startup (Xvfb) | ≈10 MB |
| Follow-up planner | p50 0.186 ms, p95 0.514 ms per ucapan |
| `win-unpacked` / `linux-unpacked` | 419 MB / 335 MB (runtime Electron) |
| Windows Portable .exe | ≈125 MB |

Optimasi renderer 3D: tier adaptif, DPR cap, FPS cap (30 di low, 10 saat sleep), pause saat tersembunyi, bloom hanya high/balanced, geometri dibangun sekali per tier, dispose lengkap saat ganti tier. FPS GPU nyata belum diukur (sandbox hanya software rendering).
