import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Backup = { id: string; reason: string; appVersion: string; createdAt: string; files: number; bytes: number; skipped: number };
type UpdateFile = { kind: 'patch' | 'full'; name: string; bytes: number; sha256: string };
type Check = { status: 'none' | 'current' | 'available' | 'unsupported'; current: string; latest?: string; message: string; page?: string; notes?: string; files?: UpdateFile[] };

const mb = (b: number) => (b / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB';
const REASON: Record<string, string> = { manual: 'manual', 'before-update': 'sebelum update', 'before-restore': 'sebelum pemulihan', 'before-memory-tidy': 'sebelum rapikan memori', 'before-memory-import': 'sebelum impor memori' };
const reason = (r: string) => REASON[r] ?? (r.startsWith('version-') ? 'ganti versi' : r);

/** Safe Update: rotating local backups, restore, and a checked update from ABUD's GitHub Releases. */
export function SafeUpdatePanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const [list, setList] = useState<{ keep: number; backups: Backup[] }>();
  const [check, setCheck] = useState<Check>();
  const [ready, setReady] = useState<UpdateFile>();
  const [busy, setBusy] = useState('');
  const load = () => api.call<{ keep: number; backups: Backup[] }>('backupList').then(setList, (e) => onNotice(String(e?.message ?? e)));
  useEffect(() => { void load(); }, []);
  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label);
    try { await f(); } catch (e) { onNotice(String((e as Error)?.message ?? e)); } finally { setBusy(''); }
  };
  return (
    <div className="safe-update">
      <h3>Cadangan & update aman</h3>
      <p className="help">ABUD menyimpan {list?.keep ?? 5} cadangan terakhir di folder data perangkat ini, otomatis setiap ganti versi dan sebelum memasang update. Tidak ada yang diunggah. File terenkripsi tetap terenkripsi.</p>
      <div className="data-actions">
        <button disabled={!!busy} onClick={() => void run('backup', async () => { const r = await api.call<{ id: string; files: number }>('backupCreate'); onNotice(`Cadangan dibuat: ${r.files} file.`); await load(); })}>{busy === 'backup' ? 'Mencadangkan…' : 'Buat cadangan sekarang'}</button>
        <button disabled={!!busy} onClick={() => void run('check', async () => { setReady(undefined); setCheck(await api.call<Check>('updateCheck')); })}>{busy === 'check' ? 'Mengecek…' : 'Cek update'}</button>
      </div>
      {check && <div role="status" className="update-check">
        <p>{check.message} Versi terpasang: {check.current}.</p>
        {check.status === 'available' && check.files?.map((f) => (
          <p key={f.name}>
            <button disabled={!!busy} onClick={() => void run('dl-' + f.kind, async () => { await api.call('updateDownload', f.kind); setReady(f); onNotice('Update diunduh dan cocok SHA-256.'); })}>
              {busy === 'dl-' + f.kind ? 'Mengunduh…' : (f.kind === 'patch' ? 'Unduh patch' : 'Unduh installer lengkap')}
            </button> {f.name} · {mb(f.bytes)}
          </p>
        ))}
        {(check.status === 'available' || check.status === 'unsupported') && check.page && <p className="help">Catatan rilis: {check.page}</p>}
      </div>}
      {ready && <p><button className="primary" disabled={!!busy} onClick={() => void run('install', async () => { await api.call('updateInstall'); })}>Pasang {ready.kind === 'patch' ? 'patch' : 'update'}</button> <small>SHA-256 {ready.sha256.slice(0, 12)}… cocok</small></p>}
      {list && list.backups.length > 0 && <table className="usage-table">
        <thead><tr><th scope="col">Cadangan</th><th scope="col">Alasan</th><th scope="col">Versi</th><th scope="col">Isi</th><th scope="col"></th></tr></thead>
        <tbody>{list.backups.map((b) => (
          <tr key={b.id}>
            <th scope="row">{new Date(b.createdAt).toLocaleString('id-ID')}</th><td>{reason(b.reason)}</td><td>{b.appVersion}</td><td>{b.files} file · {mb(b.bytes)}</td>
            <td><button disabled={!!busy} onClick={() => void run('restore', async () => { await api.call('backupRestore', b.id); })}>Pulihkan…</button></td>
          </tr>
        ))}</tbody>
      </table>}
      {list && !list.backups.length && <p className="help">Belum ada cadangan.</p>}
    </div>
  );
}
