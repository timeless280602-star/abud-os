# 3D Intelligence Core — Architecture

File: `src/core3d/` — `engine.ts` (CoreEngine), `Core3D.tsx` (wrapper React), `shaders.ts`, `visual-state.ts`, `quality.ts`, `avatar-geometry.ts`.

## Scene
- Shell obsidian (icosahedron terdisplace simplex noise) dengan fresnel crimson dan filamen iso-line anti-alias (`fwidth`).
- Glow billboard aditif, lattice wireframe redup, cincin orbit, jalur energi (pulse kecepatan = aktivitas), partikel (attract saat mendengar, expand saat riset).
- Avatar: point cloud kepala maskulin prosedural (rahang lebar, brow ridge, hidung lurus, leher & bahu) + wireframe kontur; titik rahang bergerak mengikuti amplitudo suara nyata. Geometri original, deterministik, tanpa aset pihak ketiga.
- Bloom (UnrealBloomPass) hanya di tier high/balanced.

## State → visual (`visual-state.ts`)
Setiap state asisten (idle, listening, transcribing, thinking, speaking, executing, error) dan aktivitas (research, tool, success, error) dipetakan ke target energi/spin/flow/attract/expand/tint. Audio hanya mempengaruhi visual saat listening/speaking. Sleep setelah 4 menit idle (10 fps). Tidak ada state yang dikarang.

## Kinerja & fallback (`quality.ts`)
| Tier | Partikel | Titik avatar | DPR maks | FPS | Bloom |
|---|---:|---:|---:|---:|---|
| high | 5200 | 14000 | 2 | 60 | ya |
| balanced | 2600 | 8000 | 1.5 | 60 | ya |
| low | 900 | 7000 | 1 | 30 | tidak |
| static | 0 | 0 | — | 0 | fallback 2D |

Deteksi otomatis (WebGL2, renderer software, core CPU, RAM, GPU Intel lama), turun tier otomatis bila frame > 1.5× budget, pause saat window tersembunyi, pemulihan `webglcontextlost` (3× gagal → fallback 2D), `dispose()` lengkap. Diuji di `tests/core3d.test.ts`.
