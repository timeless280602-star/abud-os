import { useState } from 'react';
import type { API } from '../shared/contracts';
import type { FileHit } from '../shared/file-index';

type Result = { built: boolean; builtAt?: number; files?: number; hits: FileHit[] };
const size = (b: number) => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB';

/** F12: search the local index of approved folders; the index is built only when the owner asks. */
export function FileSearchPanel({ api }: { api: API }) {
  const [q, setQ] = useState('');
  const [r, setR] = useState<Result>();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const run = async (fn: () => Promise<void>) => { setWorking(true); setError(''); try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); } };
  const build = () => run(async () => {
    setNote('Membaca folder yang diizinkan…');
    const x = await api.call<{ files: number; roots: number; skipped: number }>('fileIndexBuild');
    setNote(`Indeks diperbarui: ${x.files.toLocaleString('id-ID')} file dari ${x.roots} folder${x.skipped ? `, ${x.skipped} dilewati` : ''}.`);
    if (q.trim()) setR(await api.call<Result>('fileSearch', q));
  });
  return (
    <div className="file-search">
      <h3>Cari file</h3>
      <p className="help">Mencari nama, folder, dan isi file teks kecil di folder yang diizinkan di atas. Indeks dibuat hanya saat kamu menekan tombol, dan tetap di PC ini. File yang mirip kunci atau kata sandi tidak diindeks. Bisa juga lewat chat: "cari file tentang pajak".</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void run(async () => { setNote(''); setR(await api.call<Result>('fileSearch', q)); }); }}>
        <input aria-label="Kata kunci file" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} placeholder="Contoh: pdf pajak bulan lalu" />
        <button disabled={working || !q.trim()}>Cari</button>
        <button type="button" disabled={working} onClick={() => void build()}>Perbarui indeks</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
      {r && !r.built && <p>Indeks belum dibuat. Tekan "Perbarui indeks" dulu.</p>}
      {r?.built && (r.hits.length === 0
        ? <p>Tidak ada file yang cocok.</p>
        : <ul className="file-hits">{r.hits.map((h) => (
          <li key={h.path}>
            <strong dir="auto">{h.name}</strong> <small>{size(h.size)} · {new Date(h.mtime).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</small>
            <code dir="auto">{h.dir}</code>
            {h.snippet && <p dir="auto">{h.snippet}</p>}
          </li>))}</ul>)}
    </div>
  );
}
