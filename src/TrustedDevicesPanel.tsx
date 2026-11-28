import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Device = { id: string; name: string; platform: string; category: string; permissions: string[]; status: 'active' | 'suspended' | 'revoked'; pairedAt: number; lastSeenAt?: number; lastMethod?: string };
type State = { devices: Device[]; pairing: { code: string; expiresAt: number; url: string; qr: string } | null; encryption: boolean };

const PERMS: [string, string][] = [
  ['chat', 'Chat'], ['voice', 'Suara'], ['home:read', 'Lihat status rumah'], ['home:low', 'Rumah: risiko rendah (lampu, TV)'],
  ['home:moderate', 'Rumah: risiko sedang (AC, gorden)'], ['home:high', 'Rumah: risiko tinggi (kunci, keamanan)'], ['files', 'Kirim/terima file'],
  ['computer:tasks', 'Tugas di PC'], ['computer:control', 'Kontrol PC terbatas'], ['memory', 'Memori pribadi'],
];
const STATUS: Record<Device['status'], string> = { active: 'Aktif', suspended: 'Ditangguhkan', revoked: 'Dicabut' };

export function TrustedDevicesPanel({ api, bridgeOn }: { api: API; bridgeOn: boolean }) {
  const [s, setS] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());
  const load = async () => { try { setS(await api.call<State>('connectDevices')); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } };
  useEffect(() => { void load(); const t = setInterval(() => { setNow(Date.now()); void load(); }, 3000); return () => clearInterval(t); }, []);
  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } await load(); };
  const op = (id: string, o: string, extra: Record<string, unknown> = {}) => run(() => api.call('connectDevice', { id, op: o, ...extra }));
  const left = s?.pairing ? Math.max(0, Math.round((s.pairing.expiresAt - now) / 1000)) : 0;

  return (
    <div className="trusted-devices">
      <h3>Perangkat tepercaya</h3>
      <p className="help">Pasangkan sekali, lalu HP bisa terhubung lagi tanpa kode baru selama pairing HP aktif di PC. Setiap permintaan ditandatangani kunci yang tidak pernah meninggalkan HP. PC hanya menyimpan kunci publik, terenkripsi oleh sistem operasi.</p>
      {s && !s.encryption && <p className="error">Enkripsi OS tidak tersedia, jadi perangkat tepercaya tidak bisa disimpan dengan aman.</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {bridgeOn && !s?.pairing && <button disabled={!s?.encryption} onClick={() => void run(() => api.call('connectPairStart'))}>Pasangkan perangkat baru (QR)</button>}
      {!bridgeOn && <p className="help">Aktifkan pairing HP di atas untuk memasangkan atau menghubungkan perangkat.</p>}
      {s?.pairing && left > 0 && (
        <div className="pair-qr">
          <img src={s.pairing.qr} width={220} height={220} alt="Kode QR pairing ABUD" />
          <div>
            <p>Pindai dengan kamera HP (setelah sertifikat ABUD dipercaya). Berlaku {left} detik, sekali pakai.</p>
            <p>Saat HP meminta, PC akan menampilkan sidik jari perangkat. Setujui hanya jika sama dengan di HP.</p>
            <button onClick={() => void run(() => api.call('connectPairCancel'))}>Batalkan</button>
          </div>
        </div>
      )}
      {!!s?.devices.length && (
        <ul className="device-list">
          {s.devices.map((d) => (
            <li key={d.id} className={'trusted ' + d.status}>
              <div className="device-head"><strong>{d.name}</strong><small>{d.platform} · {STATUS[d.status]}</small></div>
              <small>Dipasangkan {new Date(d.pairedAt).toLocaleString('id-ID')}{d.lastSeenAt ? ' · terakhir ' + new Date(d.lastSeenAt).toLocaleString('id-ID') + ' (' + (d.lastMethod === 'remote' ? 'jarak jauh' : 'LAN') + ')' : ' · belum pernah terhubung'}</small>
              {d.status !== 'revoked' && (
                <fieldset>
                  <legend>Izin</legend>
                  {PERMS.map(([p, label]) => (
                    <label key={p} className="check">
                      <input type="checkbox" checked={d.permissions.includes(p)} onChange={(e) => void op(d.id, 'permissions', { permissions: e.target.checked ? [...d.permissions, p] : d.permissions.filter((x) => x !== p) })} />
                      {label}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="row">
                {d.status === 'active' && <button onClick={() => void op(d.id, 'suspend')}>Tangguhkan</button>}
                {d.status === 'suspended' && <button onClick={() => void op(d.id, 'resume')}>Aktifkan lagi</button>}
                {d.status !== 'revoked' && <button onClick={() => void op(d.id, 'revoke')}>Cabut akses</button>}
                <button onClick={() => void op(d.id, 'remove')}>Hapus</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {s && !s.devices.length && <p className="help">Belum ada perangkat tepercaya.</p>}
    </div>
  );
}
