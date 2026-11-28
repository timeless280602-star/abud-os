# Design System — Black & Crimson

Sumber: `src/design/tokens.css` (token), `src/design/shell.css` (shell premium), `src/styles.css` (sheet lama, semua warna dipetakan ke token).

| Token | Nilai | Pemakaian |
|---|---|---|
| `--bg` | #07070a | latar aplikasi |
| `--surface-1/2/3` | lapisan gelap bertingkat | panel, kartu, input |
| `--line`, `--line-strong` | garis hairline | border panel |
| `--text-1..4` | putih → abu redup | hierarki teks |
| `--accent` | #e0263f (crimson) | aksi utama, indikator aktif, fokus |
| `--font-sans` | Inter Variable | UI |
| `--font-display` | Space Grotesk Variable | judul |
| `--font-mono` | JetBrains Mono Variable | label teknis, status |
| `--r-*`, `--sp-*`, `--motion-*` | radius, spasi, durasi | konsistensi |

Aturan: satu warna aksen; tidak ada ikon biru/hijau di luar status semantik; fokus = `--focus-ring`; `prefers-reduced-motion` dan setting "Kurangi animasi" dihormati. Font dibundel lokal (tanpa CDN) dan tidak di-inline (CSP `default-src 'self'`).
