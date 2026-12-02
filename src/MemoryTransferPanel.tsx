import { useState } from 'react';
import type { API } from '../shared/contracts';

type Exported = { file: string; personal: number; projects: number; events: number; profile: boolean };
type Preview = { file: string; from: string; createdAt: string; summary: string };
type Applied = { personal: number; profile: number; projects: number; events: number; backup: string };

/** RC24: portable memory (passphrase-encrypted export/import) and memory tidy-up. */
export function MemoryTransferPanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [openPass, setOpenPass] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState('');
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label);
    try { await f(); } catch (e) { onNotice(String((e as Error)?.message ?? e)); } finally { setBusy(''); }
  };
  const mismatch = !!again && pass !== again;
  return (
    <div className="safe-update memory-transfer">
      <h3>Memori portabel</h3>
      <p className="help">Simpan memori ABUD (fakta yang kamu minta diingat, profil, dan catatan proyek) ke satu file terenkripsi untuk dipindah ke komputer lain. Isinya dikunci dengan frasa sandi pilihanmu; tanpa frasa itu file tidak bisa dibuka, termasuk oleh ABUD. Riwayat chat tidak ikut.</p>
      <div className="data-actions">
        <label>Frasa sandi baru <input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} minLength={8} maxLength={200} /></label>
        <label>Ulangi <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} maxLength={200} /></label>
        <button disabled={!!busy || pass.length < 8 || pass !== again} onClick={() => void run('export', async () => {
          const r = await api.call<Exported | null>('memoryExport', pass);
          if (r) { onNotice(`Memori diekspor ke ${r.file}: ${r.personal} fakta, ${r.projects} proyek, ${r.events} catatan proyek${r.profile ? ', profil' : ''}. Simpan frasa sandinya baik-baik.`); setPass(''); setAgain(''); }
        })}>{busy === 'export' ? 'Mengekspor…' : 'Ekspor memori…'}</button>
      </div>
      {mismatch && <p className="help" role="alert">Frasa sandi belum sama.</p>}
      <div className="data-actions">
        <label>Frasa sandi file <input type="password" autoComplete="off" value={openPass} onChange={(e) => setOpenPass(e.target.value)} maxLength={200} /></label>
        <button disabled={!!busy || !openPass} onClick={() => void run('preview', async () => {
          const r = await api.call<Preview | null>('memoryImportPreview', openPass);
          if (r) setPreview(r);
        })}>{busy === 'preview' ? 'Membuka…' : 'Pilih file impor…'}</button>
      </div>
      {preview && <div role="status" className="update-check">
        <p>{preview.file} · dari ABUD {preview.from} · {new Date(preview.createdAt).toLocaleString('id-ID')}</p>
        <pre className="help">{preview.summary}</pre>
        <p className="help">Hanya menambah. Yang sudah ada di komputer ini tidak ditimpa, dan cadangan dibuat dulu.</p>
        <button className="primary" disabled={!!busy} onClick={() => void run('apply', async () => {
          const r = await api.call<Applied | null>('memoryImportApply');
          if (r) { onNotice(`Impor selesai: ${r.personal} fakta, ${r.profile} isian profil, ${r.projects} proyek, ${r.events} catatan proyek.`); setPreview(undefined); setOpenPass(''); }
        })}>{busy === 'apply' ? 'Mengimpor…' : 'Impor sekarang'}</button>
      </div>}
      <div className="data-actions">
        <button disabled={!!busy} onClick={() => void run('tidy', async () => { onNotice(await api.call<string>('memoryTidy')); })}>{busy === 'tidy' ? 'Merapikan…' : 'Rapikan memori sekarang'}</button>
      </div>
      <p className="help">ABUD juga merapikan memori sendiri seminggu sekali: percakapan proyek yang lebih dari 30 hari diringkas, catatan kembar digabung. Fakta yang kamu minta diingat tidak pernah dihapus. Bisa juga lewat chat: "rapikan memori".</p>
    </div>
  );
}
