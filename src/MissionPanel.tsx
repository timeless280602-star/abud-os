import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';
import type { MissionTab, MissionView } from '../shared/mission';
import { PulsePanel } from './PulsePanel';

const LEVEL: Record<string, string> = { critical: 'Kritis', warning: 'Perlu dicek', info: 'Info' };
const TAB_LABEL: Record<MissionTab, string> = { inbox: 'Buka Kotak masuk', agents: 'Buka Agent Center', house: 'Buka ABUD Home', settings: 'Buka Pengaturan', activity: 'Buka Aktivitas' };
const when = (t: number) => new Date(t).toLocaleString('id-ID', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const gib = (x: number) => x.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' GiB';

/** F16: a single overview of ABUD's state with the items that need the owner first. Read-only; Emergency Stop stays in the header. */
export function MissionPanel({ api, onOpen }: { api: API; onOpen: (tab: MissionTab) => void }) {
  const [v, setV] = useState<MissionView>();
  const [error, setError] = useState('');
  const load = () => api.call<MissionView>('missionStatus').then((x) => { setV(x); setError(''); }, (e) => setError(String(e?.message ?? e)));
  useEffect(() => { void load(); const t = setInterval(() => void load(), 10000); return () => clearInterval(t); }, []);
  useEffect(() => api.subscribe((e) => { if (e.type === 'changed' || e.type === 'emergency') void load(); }), []);

  return (
    <section className="panel mission-panel">
      <header><h2>MISSION CONTROL</h2><span>{v ? (v.attention.some((a) => a.level !== 'info') ? 'Ada yang perlu dicek' : 'Semua berjalan normal') : 'Memuat…'}</span></header>
      <div className="fields">
        {error && <p className="error" role="alert">{error}</p>}
        {v && <>
          <div className="mission-attention" aria-live="polite">
            <h3>Perlu perhatian</h3>
            {v.attention.length === 0 && <p className="mission-ok">Tidak ada yang perlu kamu tangani sekarang.</p>}
            <ul>
              {v.attention.map((a, i) => (
                <li key={i} className={'lvl-' + a.level}>
                  <span className="mission-level">{LEVEL[a.level]}</span>
                  <span dir="auto">{a.text}</span>
                  <button type="button" className="link" onClick={() => onOpen(a.tab)}>{TAB_LABEL[a.tab]}</button>
                </li>
              ))}
            </ul>
          </div>
          <PulsePanel api={api} />
          <div className="mission-grid">
            <article>
              <h3>Tugas</h3>
              <p><b>{v.tasks.running}</b> berjalan, <b>{v.tasks.queued}</b> antre, <b>{v.tasks.failed}</b> gagal.</p>
              {v.tasks.next ? <p>Berikutnya: {v.tasks.next.title}, {when(v.tasks.next.due)}.</p> : <p>Tidak ada tugas terjadwal.</p>}
            </article>
            <article>
              <h3>Pengingat</h3>
              {v.reminders.length ? <ul>{v.reminders.map((r, i) => <li key={i}>{r.title}, {when(r.due)}</li>)}</ul> : <p>Tidak ada pengingat mendatang.</p>}
            </article>
            <article>
              <h3>Kotak masuk</h3>
              <p><b>{v.inbox.unread}</b> belum dibaca. {v.monitors.enabled} dari {v.monitors.total} pemantau aktif.</p>
              {v.inbox.latest.length > 0 && <ul>{v.inbox.latest.map((x, i) => <li key={i} dir="auto">{x.title}</li>)}</ul>}
            </article>
            <article>
              <h3>Rumah</h3>
              {v.home ? <p>{v.home.label}. {v.home.devices} perangkat{v.home.unavailable ? `, ${v.home.unavailable} tidak tersedia` : ''}. {v.home.routines} rutinitas.</p> : <p>ABUD Home belum diatur.</p>}
            </article>
            <article>
              <h3>Perangkat tepercaya</h3>
              {v.devices.length ? <ul>{v.devices.map((d, i) => <li key={i}><span className={d.online ? 'dot on' : 'dot'} aria-hidden="true" />{d.name} · {d.online ? 'aktif barusan' : 'tidak aktif'}</li>)}</ul> : <p>Belum ada HP yang dipasangkan.</p>}
            </article>
            <article>
              <h3>AI dan PC</h3>
              <p>{v.usage.todayCalls} panggilan AI hari ini, {Math.round(v.usage.cloudShare * 100)}% lewat Groq minggu ini. Biaya Rp0.</p>
              <p>RAM bebas {gib(v.system.freeRamGiB)} dari {gib(v.system.totalRamGiB)}. Model lokal: {v.system.localModel}.</p>
            </article>
          </div>
          {v.locked && <p className="mission-stop" role="status">Emergency Stop aktif. Lanjutkan lewat tombol di bagian atas setelah keadaan aman.</p>}
        </>}
      </div>
    </section>
  );
}
