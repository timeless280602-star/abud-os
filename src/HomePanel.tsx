import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';
import { CATEGORY_LABEL, type ActionName, type Device } from '../shared/home/model';

type Status = {
  mode: 'off' | 'home-assistant' | 'simulator'; simulated: boolean; connected: boolean; message: string; haUrl?: string;
  devices: Device[]; scenes: { id: string; name: string; steps: number }[]; updatedAt: number;
  limits: { remoteEnabled: boolean; climate?: { min: number; max: number }; maxVolume?: number }; aliases: Record<string, string[]>;
  routines: { id: string; name: string; when: string; enabled: boolean; steps: unknown[]; lastRunAt?: number; lastResult?: string }[];
  energy: { totalW: number; power: { id: string; name: string; room?: string; w: number }[]; energy: { id: string; name: string; kwh: number }[]; stale: string[] };
  energyCost?: { perHourNow: number; energy: { id: string; name: string; rp: number }[] }; tariff?: number;
};

function describe(d: Device): string {
  const s = d.state, parts: string[] = [];
  if (!d.available) return 'Tidak terhubung';
  if (s.on !== undefined) parts.push(s.on ? 'Menyala' : 'Mati');
  if (d.category === 'light' && s.on && s.brightness !== undefined) parts.push(s.brightness + '%');
  if (s.temperature !== undefined) parts.push('target ' + s.temperature + '°C');
  if (s.currentTemperature !== undefined) parts.push('ruang ' + s.currentTemperature + '°C');
  if (s.volume !== undefined) parts.push('volume ' + s.volume + (s.muted ? ' (bisu)' : ''));
  if (s.locked !== undefined) parts.push(s.locked ? 'Terkunci' : 'Tidak terkunci');
  if (s.position !== undefined) parts.push('posisi ' + s.position + '%');
  if (d.category === 'sensor' && s.value !== undefined) parts.push(String(s.value) + (s.unit ? ' ' + s.unit : ''));
  return parts.join(' · ') || 'Status tidak diketahui';
}

export function HomePanel({ api, busy }: { api: API; busy: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [url, setUrl] = useState('http://homeassistant.local:8123');
  const [token, setToken] = useState('');
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [rules, setRules] = useState<{ remoteEnabled: boolean; min: number; max: number; vol: string } | null>(null);
  useEffect(() => { if (status && !rules) setRules({ remoteEnabled: status.limits.remoteEnabled, min: status.limits.climate?.min ?? 18, max: status.limits.climate?.max ?? 28, vol: status.limits.maxVolume === undefined ? '' : String(status.limits.maxVolume) }); }, [status]);
  const [pinOn, setPinOn] = useState<boolean | null>(null);
  useEffect(() => { void api.call<{ configured: boolean }>('ownerPinStatus').then((r) => setPinOn(r.configured)).catch(() => {}); }, []);
  const load = async () => { try { setStatus(await api.call<Status>('homeStatus')); } catch (e) { setError(String(e instanceof Error ? e.message : e)); } };
  useEffect(() => { void load(); const t = setInterval(() => void load(), 15000); return () => clearInterval(t); }, []);
  const run = async (fn: () => Promise<unknown>) => {
    setWorking(true); setError(''); setNote('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); await load(); }
  };
  const act = (d: Device, action: ActionName, params?: Record<string, number | string | boolean>) =>
    run(async () => { const r = await api.call<{ text: string }>('homeAct', { deviceId: d.id, action, params }); setNote(r.text); });
  const has = (d: Device, a: ActionName) => d.actions.some((x) => x.name === a);
  const devices = (status?.devices ?? []).filter((d) => d.category !== 'sensor' || d.state.powerW !== undefined || typeof d.state.value === 'number');
  const rooms = [...new Set(devices.map((d) => d.room ?? 'Tanpa ruangan'))].sort();
  const disabled = busy || working;

  return (
    <section className="panel home-panel">
      <header><h2>ABUD HOME</h2><span>{status?.simulated ? 'SIMULASI' : status?.connected ? 'TERHUBUNG' : 'BELUM TERHUBUNG'}</span></header>
      <div className="fields">
        <p className={status?.simulated ? 'home-sim' : undefined}>{status?.message ?? 'Memuat…'}</p>
        {status && status.mode === 'off' && (
          <div className="home-connect">
            <p>Hubungkan Home Assistant di jaringan rumah. Buat <b>long-lived access token</b> di profil Home Assistant, lalu tempel di sini. Token disimpan terenkripsi di PC ini.</p>
            <label>Alamat Home Assistant<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://homeassistant.local:8123" /></label>
            <label>Access token<input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" /></label>
            <div className="row">
              <button disabled={disabled || !token.trim()} onClick={() => void run(() => api.call('homeConnect', { url, token }))}>Hubungkan</button>
              <button disabled={disabled} onClick={() => void run(() => api.call('homeSimulator', true))}>Coba mode simulasi</button>
            </div>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {note && <pre className="home-result">{note}</pre>}
        {rooms.map((room) => (
          <div key={room} className="home-room">
            <h3>{room}</h3>
            <div className="home-grid">
              {devices.filter((d) => (d.room ?? 'Tanpa ruangan') === room).map((d) => (
                <article key={d.id} className={'device-card' + (d.available ? '' : ' offline')}>
                  <div className="device-head"><strong>{d.name}</strong><small>{CATEGORY_LABEL[d.category]}</small></div>
                  <p>{describe(d)}</p>
                  <div className="row">
                    {has(d, 'power_on') && <button disabled={disabled || !d.available || d.state.on === true} onClick={() => void act(d, 'power_on')}>Nyalakan</button>}
                    {has(d, 'power_off') && <button disabled={disabled || !d.available || d.state.on === false} onClick={() => void act(d, 'power_off')}>Matikan</button>}
                    {has(d, 'set_temperature') && d.state.temperature !== undefined && <>
                      <button aria-label={'Turunkan suhu ' + d.name} disabled={disabled || !d.available} onClick={() => void act(d, 'set_temperature', { temperature: d.state.temperature! - 1 })}>−1°</button>
                      <button aria-label={'Naikkan suhu ' + d.name} disabled={disabled || !d.available} onClick={() => void act(d, 'set_temperature', { temperature: d.state.temperature! + 1 })}>+1°</button></>}
                    {(has(d, 'set_volume') || has(d, 'volume_step')) && <>
                      <button aria-label={'Kecilkan volume ' + d.name} disabled={disabled || !d.available} onClick={() => void act(d, has(d, 'volume_step') ? 'volume_step' : 'set_volume', has(d, 'volume_step') ? { delta: -10 } : { volume: Math.max(0, (d.state.volume ?? 0) - 10) })}>Vol −</button>
                      <button aria-label={'Besarkan volume ' + d.name} disabled={disabled || !d.available} onClick={() => void act(d, has(d, 'volume_step') ? 'volume_step' : 'set_volume', has(d, 'volume_step') ? { delta: 10 } : { volume: Math.min(100, (d.state.volume ?? 0) + 10) })}>Vol +</button></>}
                  </div>
                  {has(d, 'set_brightness') && d.available && (
                    <label className="device-slider">Kecerahan
                      <input type="range" min={1} max={100} defaultValue={d.state.brightness || 50} disabled={disabled}
                        onPointerUp={(e) => void act(d, 'set_brightness', { brightness: Number((e.target as HTMLInputElement).value) })}
                        onKeyUp={(e) => { if (e.key === 'Enter') void act(d, 'set_brightness', { brightness: Number((e.target as HTMLInputElement).value) }); }} />
                    </label>
                  )}
                  <details className="device-alias">
                    <summary>Nama lain{status?.aliases[d.id]?.length ? ': ' + status.aliases[d.id].join(', ') : ''}</summary>
                    <form onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('a') ?? ''); void run(() => api.call('homeAlias', { deviceId: d.id, aliases: v.split(',').map((x) => x.trim()).filter(Boolean) })); }}>
                      <label>Pisahkan dengan koma, misalnya "lampu dekat sofa"<input name="a" defaultValue={(status?.aliases[d.id] ?? []).join(', ')} maxLength={340} /></label>
                      <button disabled={disabled}>Simpan nama lain</button>
                    </form>
                  </details>
                  <small className="device-meta">{d.provider === 'simulator' ? 'Simulasi' : 'Home Assistant'} · {d.evidence === 'reported' ? 'dilaporkan perangkat' : d.evidence}</small>
                </article>
              ))}
            </div>
          </div>
        ))}
        {!!status?.scenes.length && (
          <div className="home-room">
            <h3>Scene</h3>
            <p>Ucapkan atau ketik nama scene, misalnya “aktifin {status.scenes[0].name.toLowerCase()}”. ABUD menampilkan langkahnya dan minta konfirmasi sebelum menjalankan.</p>
            <ul>{status.scenes.map((s) => <li key={s.id}>{s.name} · {s.steps} langkah</li>)}</ul>
          </div>
        )}
        {status && status.mode !== 'off' && (status.energy.power.length > 0 || status.energy.energy.length > 0) && (
          <div className="home-room home-energy">
            <h3>Energi</h3>
            {status.energy.power.length > 0 && <p><b>{status.energy.totalW.toLocaleString('id-ID')} W</b> sekarang, dari {status.energy.power.length} sensor daya.</p>}
            <ul>
              {status.energy.power.map((p) => <li key={p.id}>{p.name}{p.room ? ' · ' + p.room : ''}: {p.w.toLocaleString('id-ID')} W</li>)}
              {status.energy.energy.map((e) => <li key={e.id}>{e.name}: {e.kwh.toLocaleString('id-ID')} kWh</li>)}
            </ul>
            {status.energyCost ? <p>Perkiraan biaya: sekitar <b>Rp{status.energyCost.perHourNow.toLocaleString('id-ID')}</b> per jam pada daya ini{status.energyCost.energy.length ? '; ' + status.energyCost.energy.map((e) => `${e.name} Rp${e.rp.toLocaleString('id-ID')}`).join(', ') : ''}. Tarif Rp{(status.tariff ?? 0).toLocaleString('id-ID')}/kWh dari Pengaturan, tanpa pajak dan biaya beban.</p> : <p className="help">Isi tarif listrik di Pengaturan → Personalisasi untuk melihat perkiraan biaya.</p>}
            {status.energy.stale.length > 0 && <p className="help">Tidak terhubung: {status.energy.stale.join(', ')}.</p>}
            <p className="help">Hanya perangkat yang punya sensor daya/energi yang dihitung. ABUD tidak menebak pemakaian perangkat lain.</p>
          </div>
        )}
        {status && status.mode !== 'off' && (
          <div className="home-room home-routines">
            <h3>Rutinitas</h3>
            <p className="help">Buat lewat chat atau suara, misalnya "setiap hari jam 18.00 nyalain lampu teras" atau "hari kerja jam 6 pagi aktifin mode kerja". ABUD menampilkan langkahnya dan minta konfirmasi sebelum menyimpan. Rutinitas berjalan di PC ini saat ABUD terbuka, tidak menjalankan aksi berisiko tinggi, dan jadwal yang terlewat tidak dikejar.</p>
            {!status.routines.length && <p className="help">Belum ada rutinitas.</p>}
            <ul className="routine-list">
              {status.routines.map((r) => (
                <li key={r.id} className={r.enabled ? '' : 'off'}>
                  <div className="device-head"><strong>{r.name}</strong><small>{r.enabled ? 'Aktif' : 'Nonaktif'} · {r.steps.length} langkah</small></div>
                  {r.lastRunAt && <small>Terakhir {new Date(r.lastRunAt).toLocaleString('id-ID')}: {r.lastResult}</small>}
                  <div className="row">
                    <button disabled={disabled} onClick={() => void run(() => api.call('homeRoutine', { id: r.id, op: r.enabled ? 'disable' : 'enable' }))}>{r.enabled ? 'Nonaktifkan' : 'Aktifkan'}</button>
                    <button disabled={disabled} onClick={() => void run(() => api.call('homeRoutine', { id: r.id, op: 'delete' }))}>Hapus</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {status && status.mode !== 'off' && (
          <div className="home-room home-routines">
            <h3>Scene hasil demonstrasi</h3>
            <p className="help">Ajari ABUD dengan contoh: katakan "mulai rekam", beri perintah rumah satu per satu, lalu "simpan sebagai pulang kerja". Setelah itu cukup bilang "jalankan mode pulang kerja". Setiap langkah tetap diperiksa dan scene selalu minta konfirmasi. Membuka kunci tidak pernah direkam.</p>
            {!status.scenes.some((x) => x.id.startsWith('taught:')) && <p className="help">Belum ada scene hasil demonstrasi.</p>}
            <ul className="routine-list">
              {status.scenes.filter((x) => x.id.startsWith('taught:')).map((x) => (
                <li key={x.id}>
                  <div className="device-head"><strong>{x.name}</strong><small>{x.steps} langkah</small></div>
                  <div className="row"><button disabled={disabled} onClick={() => void run(() => api.call('homeSceneDelete', x.id))}>Hapus</button></div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {status && status.mode !== 'off' && rules && (
          <div className="home-room home-rules">
            <h3>Aturan rumah</h3>
            <label className="check"><input type="checkbox" checked={rules.remoteEnabled} onChange={(e) => setRules({ ...rules, remoteEnabled: e.target.checked })} />Izinkan kontrol dari luar rumah (perangkat tepercaya lewat VPN pribadi)</label>
            <p className="help">Mati = Local Only: perintah dari luar jaringan rumah selalu ditolak. Aksi berisiko tinggi seperti membuka kunci tetap butuh konfirmasi di PC.</p>
            <div className="row">
              <label>Suhu AC minimum (°C)<input type="number" min={16} max={32} value={rules.min} onChange={(e) => setRules({ ...rules, min: Number(e.target.value) })} /></label>
              <label>Suhu AC maksimum (°C)<input type="number" min={16} max={32} value={rules.max} onChange={(e) => setRules({ ...rules, max: Number(e.target.value) })} /></label>
              <label>Volume maks. (kosong = bebas)<input type="number" min={0} max={100} value={rules.vol} onChange={(e) => setRules({ ...rules, vol: e.target.value })} /></label>
            </div>
            <form className="owner-pin" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), pin = String(f.get('pin') ?? ''), again = String(f.get('again') ?? ''), current = String(f.get('current') ?? ''); const form = e.currentTarget; void run(async () => { if (pin !== again) throw Error('Kedua PIN baru tidak sama.'); const r = await api.call<{ configured: boolean }>('ownerPinSet', { pin, ...(pinOn ? { current } : {}) }); setPinOn(r.configured); form.reset(); setNote('PIN pemilik disimpan.'); }); }}>
              <p className="help">PIN pemilik ({pinOn ? 'sudah diatur' : 'belum diatur'}) dibutuhkan untuk aksi berisiko tinggi seperti membuka kunci pintu, dan hanya bisa dimasukkan di PC ini. Disimpan sebagai hash scrypt terenkripsi; 5 kali salah mengunci PIN selama 5 menit.</p>
              <div className="row">
                {pinOn && <label>PIN saat ini<input name="current" type="password" inputMode="numeric" autoComplete="off" maxLength={12} /></label>}
                <label>PIN baru (6–12 angka)<input name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={12} /></label>
                <label>Ulangi PIN baru<input name="again" type="password" inputMode="numeric" autoComplete="off" maxLength={12} /></label>
              </div>
              <button disabled={disabled}>{pinOn ? 'Ganti PIN' : 'Atur PIN'}</button>
            </form>
            <button disabled={disabled} onClick={() => void run(async () => { await api.call('homeLimits', { remoteEnabled: rules.remoteEnabled, climate: { min: rules.min, max: rules.max }, ...(rules.vol.trim() === '' ? {} : { maxVolume: Number(rules.vol) }) }); setNote('Aturan rumah disimpan.'); })}>Simpan aturan rumah</button>
          </div>
        )}
        {status && status.mode !== 'off' && (
          <div className="row">
            <button disabled={disabled} onClick={() => void run(() => status.simulated ? api.call('homeSimulator', false) : api.call('homeDisconnect'))}>{status.simulated ? 'Keluar dari simulasi' : 'Putuskan Home Assistant'}</button>
          </div>
        )}
      </div>
    </section>
  );
}
