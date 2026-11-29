import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { API } from '../shared/contracts';
import type { BoxFilter, BoxView } from '../electron/guardian';

type Pending = { id: string; tool: string; level: number; label: string; args: string; at: number; expiresAt: number; phoneAllowed: boolean };
const LEVEL: Record<number, string> = { 0: 'baca saja', 1: 'buat lokal', 2: 'buka & web', 3: 'aksi di aplikasi lain', 4: 'kirim / hapus / bayar' };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Approval Center UI (roadmap P4): every Guardian request waiting for the owner, shown in the main
 * window next to the system dialog. The first answer wins (this bar, the dialog, or a trusted phone).
 */
export function ApprovalBar({ api }: { api: API }) {
  const [items, setItems] = useState<Pending[]>([]);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    const load = () => void api.call<{ items: Pending[] }>('approvals').then((r) => setItems(r.items)).catch(() => undefined);
    load();
    const off = api.subscribe((e) => { if (e.type === 'approvals') load(); });
    return off;
  }, [api]);
  useEffect(() => {
    if (!items.length) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [items.length]);
  if (!items.length) return null;
  const decide = async (id: string, allow: boolean) => {
    setBusy(id); setNote('');
    try { await api.call('approvalDecide', { id, allow }); setItems((x) => x.filter((i) => i.id !== id)); }
    catch (e) { setNote(msg(e)); }
    finally { setBusy(''); }
  };
  // A portal keeps the bar above the HUD and footer, whatever stacking context the current tab creates.
  return createPortal(
    <section className="approval-bar" role="region" aria-label="Persetujuan Guardian" aria-live="polite">
      <h2>Guardian menunggu izinmu</h2>
      <ul>
        {items.map((i) => {
          const left = Math.max(0, Math.round((i.expiresAt - now) / 1000));
          return (
            <li key={i.id} data-level={i.level}>
              <div>
                <strong>{i.tool}</strong> <span className="approval-level">level {i.level} · {LEVEL[i.level] ?? i.label}</span>
                <code>{i.args}</code>
                <small>{left > 0 ? `Otomatis ditolak dalam ${left} detik.` : 'Waktu habis.'}{i.level >= 4 ? ' Level 4 hanya bisa disetujui di PC ini.' : ' Bisa juga dijawab dari HP tepercaya.'}</small>
              </div>
              <div className="row">
                <button type="button" disabled={!!busy} onClick={() => void decide(i.id, false)}>Tolak</button>
                <button type="button" className="primary" disabled={!!busy} onClick={() => void decide(i.id, true)}>{busy === i.id ? 'Menyimpan…' : 'Izinkan sekali'}</button>
              </div>
            </li>
          );
        })}
      </ul>
      {note && <p className="error" role="alert">{note}</p>}
    </section>,
    document.body,
  );
}

const FILTERS: { id: BoxFilter; label: string }[] = [
  { id: 'semua', label: 'Semua' }, { id: 'disetujui', label: 'Disetujui' }, { id: 'ditolak', label: 'Ditolak' }, { id: 'simulasi', label: 'Simulasi' }, { id: 'gagal', label: 'Gagal' },
];
const when = (iso: string) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });

/** The Black Box as a list: what the AI did, at which level, who approved it, and whether the log is intact. */
export function GuardianLogPanel({ api }: { api: API }) {
  const [filter, setFilter] = useState<BoxFilter>('semua');
  const [level, setLevel] = useState<string>('');
  const [v, setV] = useState<BoxView & { autoLevel: number }>();
  const [error, setError] = useState('');
  const load = () => api.call<BoxView & { autoLevel: number }>('guardianLog', { filter, limit: 50, ...(level ? { level: Number(level) } : {}) }).then((x) => { setV(x); setError(''); }, (e) => setError(msg(e)));
  useEffect(() => {
    void load();
    const off = api.subscribe((e) => { if (e.type === 'approvals' || e.type === 'changed') void load(); });
    return off;
  }, [api, filter, level]);
  return (
    <div className="guardian-log">
      <h3>Approval Center · Black Box</h3>
      <p className="help">Semua tindakan AI tercatat di sini dengan rantai hash. Permintaan izin yang sedang menunggu muncul di pojok kanan bawah jendela ABUD.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {v && <>
        <p role="status" className={v.check.ok ? 'guardian-ok' : 'error'}>
          {v.check.ok ? `Rantai hash utuh (${v.check.count} catatan): tidak ada yang diubah atau dihapus.` : `Peringatan: rantai hash putus di catatan ke-${(v.check.brokenAt ?? 0) + 1}. File log mungkin diubah di luar ABUD.`}
        </p>
        <p className="guardian-stats">Batas otomatis: level {v.autoLevel} · {v.stats.total} tindakan · {v.stats.approved} disetujui · {v.stats.refused} ditolak · {v.stats.shadow} simulasi · {v.stats.failed} gagal</p>
        <div className="row guardian-filters">
          {FILTERS.map((f) => <button type="button" key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
          <label>Level<select value={level} onChange={(e) => setLevel(e.target.value)}><option value="">semua</option>{[0, 1, 2, 3, 4].map((l) => <option key={l} value={l}>{l} · {LEVEL[l]}</option>)}</select></label>
        </div>
        {v.entries.length ? (
          <table className="usage-table guardian-table">
            <thead><tr><th scope="col">Waktu</th><th scope="col">Tool</th><th scope="col">Level</th><th scope="col">Hasil</th><th scope="col">Lewat</th></tr></thead>
            <tbody>{v.entries.map((e, i) => (
              <tr key={e.at + i}>
                <td>{when(e.at)}</td>
                <th scope="row" title={e.args}>{e.tool}</th>
                <td>{e.level}</td>
                <td>{e.shadow ? 'simulasi' : e.approved === false ? 'ditolak' : e.outcome}{e.approved === true ? ' · disetujui' : ''}</td>
                <td>{e.via}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="help">Belum ada tindakan untuk filter ini.</p>}
        <button type="button" className="link" onClick={() => void load()}>Muat ulang</button>
      </>}
    </div>
  );
}
