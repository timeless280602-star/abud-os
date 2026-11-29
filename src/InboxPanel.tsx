import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Source = 'monitor' | 'reminder' | 'task' | 'home' | 'connect' | 'gmail';
type Item = { id: string; source: Source; title: string; detail: string; at: number; read: boolean };
type Rule = { id: string; kind: string; label: string; enabled: boolean };
const SOURCE_LABEL: Record<Source, string> = { monitor: 'Pemantau', reminder: 'Pengingat', task: 'Tugas', home: 'ABUD Home', connect: 'Perangkat', gmail: 'Gmail' };
const KIND_LABEL: Record<string, string> = { folder: 'Folder', device: 'Perangkat rumah', power: 'Daya listrik', ram: 'RAM PC', task_failed: 'Tugas gagal', site: 'Situs/server' };

export function InboxPanel({ api }: { api: API }) {
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [filter, setFilter] = useState<Source | ''>('');
  const [rules, setRules] = useState<Rule[]>([]);
  const [request, setRequest] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [working, setWorking] = useState(false);

  const load = async () => {
    const r = await api.call<{ items: Item[]; unread: number }>('inboxList', filter ? { source: filter } : undefined);
    setItems(r.items); setUnread(r.unread);
    setRules((await api.call<{ rules: Rule[] }>('monitorList')).rules);
  };
  useEffect(() => { void load().catch((e) => setError(String(e?.message ?? e))); }, [filter]);
  useEffect(() => api.subscribe((e) => { if (e.type === 'changed') void load().catch(() => {}); }), [filter]);
  const run = async (fn: () => Promise<unknown>) => {
    setWorking(true); setError(''); setNote('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); await load().catch(() => {}); }
  };
  const when = (t: number) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section className="panel inbox-panel">
      <header><h2>KOTAK MASUK</h2><span>{unread ? unread + ' belum dibaca' : 'Semua sudah dibaca'}</span></header>
      <div className="fields">
        <p className="help">Satu tempat untuk pengingat, hasil tugas, rutinitas rumah, aksi dari perangkat tepercaya, temuan pemantau, dan email Gmail yang belum dibaca. Semua tersimpan di PC ini.</p>
        <div className="row inbox-filters" role="group" aria-label="Saring sumber">
          <button aria-pressed={!filter} onClick={() => setFilter('')}>Semua</button>
          {(Object.keys(SOURCE_LABEL) as Source[]).map((s) => <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>{SOURCE_LABEL[s]}</button>)}
        </div>
        <div className="row">
          <button disabled={working} onClick={() => void run(async () => { const r = await api.call<{ added: number }>('inboxGmail'); setNote(r.added ? r.added + ' email baru masuk.' : 'Tidak ada email baru yang belum dibaca.'); })}>Ambil email Gmail</button>
          <button disabled={working || !unread} onClick={() => void run(() => api.call('inboxMark', 'all'))}>Tandai semua dibaca</button>
          <button disabled={working || !items.some((i) => i.read)} onClick={() => void run(() => api.call('inboxClearRead'))}>Hapus yang sudah dibaca</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {note && <p role="status">{note}</p>}
        <ul className="inbox-list">
          {items.length === 0 && <li className="inbox-empty">Belum ada yang masuk{filter ? ' dari ' + SOURCE_LABEL[filter] : ''}.</li>}
          {items.map((i) => (
            <li key={i.id} className={i.read ? 'read' : 'unread'}>
              <div className="inbox-meta"><span className={'inbox-source src-' + i.source}>{SOURCE_LABEL[i.source]}</span><time>{when(i.at)}</time></div>
              <strong dir="auto">{i.title}</strong>
              {i.detail && <p dir="auto">{i.detail}</p>}
              {!i.read && <button className="link" disabled={working} onClick={() => void run(() => api.call('inboxMark', i.id))}>Tandai dibaca</button>}
            </li>
          ))}
        </ul>

        <h3>Pemantauan</h3>
        <p className="help">Pemantau hanya memberi tahu, tidak pernah menjalankan tindakan. Folder harus sudah diizinkan di Pengaturan → Skills. Dicek setiap 30 detik saat ABUD terbuka.</p>
        <form className="monitor-add" onSubmit={(e) => { e.preventDefault(); void run(async () => { const r = await api.call<{ added: Rule; probe?: string }>('monitorFromText', request); setNote('Pemantauan ditambah: ' + r.added.label + (r.probe ? '. Cek pertama ' + r.probe.replace(/^- /, '') : '')); setRequest(''); }); }}>
          <label>Tambah pemantauan<input value={request} onChange={(e) => setRequest(e.target.value)} maxLength={300} placeholder='Contoh: pantau folder Downloads, kabari kalau ada file PDF baru · pantau situs tokoku.com' /></label>
          <button disabled={working || request.trim().length < 5}>Tambah</button>
        </form>
        <ul className="monitor-list">
          {rules.length === 0 && <li className="inbox-empty">Belum ada pemantauan. Coba juga "kabari kalau RAM di bawah 2 GB" atau "kabari kalau ada tugas yang gagal".</li>}
          {rules.map((r) => (
            <li key={r.id}>
              <span><small>{KIND_LABEL[r.kind] ?? r.kind}</small> {r.label}</span>
              <label className="check"><input type="checkbox" checked={r.enabled} disabled={working} onChange={(e) => void run(() => api.call('monitorToggle', { id: r.id, enabled: e.target.checked }))} />Aktif</label>
              <button className="link" disabled={working} onClick={() => void run(() => api.call('monitorRemove', r.id))}>Hapus</button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
