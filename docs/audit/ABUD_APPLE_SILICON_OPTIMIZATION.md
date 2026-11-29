# ABUD — Apple Silicon & Hardware-Aware Local AI

Berisi kondisi aktual + rekomendasi. **Tidak ada angka benchmark Mac** karena tidak ada hardware Mac di audit; semua angka di bawah adalah kriteria/target, bukan hasil.

## 1. Kondisi aktual
| Aspek | Windows (RTX 3060 Ti 8 GB, RAM 32 GB) | macOS Apple Silicon | macOS Intel |
|---|---|---|---|
| Deteksi hardware | `os.freemem/totalmem` + `nvidia-smi` (VRAM terpakai/total, utilisasi) → `gpuModelPlan` | hanya `os.freemem/totalmem`; tidak tahu chip/unified memory | sama |
| LLM lokal | Ollama (CUDA) — diuji: qwen3:4b, qwen2.5vl:7b | Ollama (Metal otomatis oleh Ollama) — NOT TESTED | Ollama CPU — NOT TESTED |
| STT lokal | faster-whisper CUDA → CPU fallback (diuji di PC bara) | faster-whisper CPU (ctranslate2 tidak memakai Metal) | CPU |
| Wake word | onnxruntime CPU | onnxruntime CPU (wheel arm64 belum diuji) | CPU |
| TTS lokal | SAPI | `say` | `say` |
| Native module | tidak ada di runtime app → ARM64 aman | — | — |

## 2. Strategi per perangkat
| Perangkat | Strategi | Komponen |
|---|---|---|
| **Windows + NVIDIA (8 GB VRAM)** | satu model LLM aktif di GPU (≤ ~5 GB untuk Q4 7–8B), vision dimuat on-demand lalu `keep_alive` pendek; STT faster-whisper `int8_float16` di GPU hanya saat LLM idle, selain itu CPU; jangan jalankan LLM + VLM + STT GPU bersamaan | Ollama `keep_alive`, antrean inferensi lokal (RESOURCE GOVERNOR), NVML/nvidia-smi |
| Windows tanpa NVIDIA | CPU inference model kecil (≤4B Q4), cloud opt-in untuk tugas berat; Vulkan backend llama.cpp sebagai riset | Ollama CPU |
| **macOS Apple Silicon** | Ollama/llama.cpp Metal; pilih model berdasarkan unified memory (mis. 8 GB → ≤3–4B, 16 GB → 7–8B, ≥32 GB → 14B); STT lokal via whisper.cpp (Metal) atau mlx-whisper; pantau memory pressure, bukan VRAM | `sysctl hw.memsize`, `machdep.cpu.brand_string`, `memory_pressure`/`vm_stat`; MLX (MIT) opsional |
| macOS Intel | CPU inference model kecil + cloud opt-in; jangan janjikan GPU | Ollama CPU |

Sumber prinsip: llama.cpp (MIT) mendukung Metal/CUDA/Vulkan; MLX (MIT) untuk Apple Silicon; OpenJarvis menekankan energi & latensi sebagai metrik utama. Lisensi harus dicek ulang sebelum integrasi.

## 3. Hardware capability detection (usulan)
```ts
type HardwareProfile = {
  os: 'win32'|'darwin'|'linux'; arch: 'x64'|'arm64';
  cpu: string; cores: number; ramGiB: number;
  gpu: { vendor: 'nvidia'|'apple'|'amd'|'intel'|'none'; vramGiB: number|null; unifiedMemory: boolean } ;
  accel: ('cuda'|'metal'|'vulkan'|'directml'|'cpu')[];
};
```
Router (CORTEX) memakai profil ini + beban saat ini untuk memilih model; nilai yang tidak bisa dibaca = `null` dan ditampilkan "unavailable".

## 4. Profil mode
| Mode | Perilaku |
|---|---|
| FAST | model kecil lokal / Groq low effort, jawaban singkat |
| ORIGINAL | konfigurasi yang disetujui bara: Groq Free + Fish drama-3 (kredit) + lokal untuk privat — tidak diubah tanpa alasan |
| DEEP INTELLIGENCE | effort tinggi, council opsional |
| LOCAL / GHOST | lokal saja, jaringan dibatasi |
| GAMING | unload model GPU, hands-free off, screen capture off |
| MEETING | prioritas STT + notulen, LLM kecil |
| AUTONOMOUS WORK | task engine dengan budget waktu/API |

## 5. Pengukuran yang dibutuhkan (BLOCKED, prosedur)
Di setiap mesin: catat waktu token pertama dan token/detik untuk model yang dipakai, RAM/VRAM/unified memory saat (a) idle, (b) chat, (c) chat + vision, (d) chat + STT; suhu dan daya bila sensor tersedia. Simpan sebagai JSON di `EVIDENCE/benchmark/` dengan nama mesin.
