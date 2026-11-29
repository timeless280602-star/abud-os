import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Row = { id: string; label: string; why: string; state: string };
type Status = { needed: boolean; rows: Row[]; stt: { groqWhisper: boolean; groqKey: boolean } };
const STATE: Record<string, string> = { granted: 'Diizinkan', denied: 'Belum diizinkan', 'not-determined': 'Belum ditanya', restricted: 'Dibatasi sistem', unknown: 'Belum diketahui' };

/** First launch on a Mac: one screen that asks for every permission ABUD needs and shows what macOS reports. */
export function MacSetup({ api }: { api: API }) {
  const [s, setS] = useState<Status>();
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    const load = () => void api.call<Status>('macSetupStatus').then(setS).catch(() => undefined);
    load();
    return api.subscribe((e) => { if (e.type === 'macSetup') load(); });
  }, [api]);
  if (!s?.needed) return null;
  const ask = async (id: string) => {
    setBusy(id); setNote('');
    try { const rows = await api.call<Row[]>('macSetupRequest', id); setS({ ...s, rows }); }
    catch (e) { setNote(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); }
  };
  const groqWhisper = async () => {
    setBusy('stt'); setNote('');
    try {
      const snap = await api.call<{ preferences: Record<string, unknown> }>('snapshot');
      await api.call('saveSettings', { preferences: { ...snap.preferences, groqFreeStt: true } });
      setS({ ...s, stt: { ...s.stt, groqWhisper: true } });
    } catch (e) { setNote(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); }
  };
  const finish = async () => { await api.call('macSetupFinish').catch(() => undefined); setS({ ...s, needed: false }); };
  return (
    <div className="reauth-backdrop" role="dialog" aria-modal="true" aria-labelledby="mac-setup-title">
      <div className="reauth-card mac-setup">
        <h2 id="mac-setup-title">Siapkan ABUD di Mac ini</h2>
        <p className="help">Sekali saja. macOS akan menampilkan beberapa jendela izin. Rekam layar dan Aksesibilitas hanya bisa dinyalakan di System Preferences, jadi panelnya dibuka otomatis: centang ABUD OS di sana, lalu kembali ke sini.</p>
        <ul className="mac-setup-rows">
          {s.rows.map((r) => (
            <li key={r.id} data-state={r.state}>
              <div><strong>{r.label}</strong><small>{r.why}</small></div>
              <span className="mac-state">{STATE[r.state] ?? r.state}</span>
              {r.state !== 'granted' && <button type="button" disabled={!!busy} onClick={() => void ask(r.id)}>{busy === r.id ? 'Menunggu…' : 'Izinkan'}</button>}
            </li>
          ))}
          <li data-state={s.stt.groqWhisper ? 'granted' : 'denied'}>
            <div><strong>Pengenal suara</strong><small>Mac ini tidak memakai AI lokal, jadi ucapan diubah jadi teks oleh Groq Whisper (gratis).</small></div>
            <span className="mac-state">{s.stt.groqWhisper ? 'Aktif' : s.stt.groqKey ? 'Belum aktif' : 'Isi key Groq dulu'}</span>
            {!s.stt.groqWhisper && s.stt.groqKey && <button type="button" disabled={!!busy} onClick={() => void groqWhisper()}>{busy === 'stt' ? 'Menunggu…' : 'Aktifkan'}</button>}
          </li>
        </ul>
        {!s.stt.groqKey && <p className="help">Isi Groq API key di Pengaturan → Suara, lalu buka setup ini lagi dengan mengetik "setup izin mac".</p>}
        {note && <p className="error" role="alert">{note}</p>}
        <div className="row">
          <button type="button" disabled={!!busy} onClick={() => void ask('all')}>{busy === 'all' ? 'Meminta izin…' : 'Izinkan semua'}</button>
          <button type="button" disabled={!!busy} onClick={() => void finish()}>Selesai</button>
        </div>
      </div>
    </div>
  );
}
