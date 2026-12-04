import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Model = { id: string; label: string; approxMB: number; minRamGB: number; note: string };
type Status = { supported: boolean; reason: string; enabled: boolean; model: string; installed: string[]; running: boolean; downloading: { model: string; done: number; total: number } | null; error: string; models: Model[] };

const mb = (n: number) => Math.round(n / 2 ** 20).toLocaleString('id-ID');

/** RC35: AI offline (llama.cpp) for devices without Ollama, e.g. MacBook Air 2015. */
export function OfflineAiPanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const [s, setS] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const refresh = () => api.call<Status>('offlineStatus').then(setS).catch(() => undefined);
  useEffect(() => { void refresh(); }, [api]);
  useEffect(() => {
    if (!s?.downloading) return;
    const t = setInterval(() => void refresh(), 1000);
    return () => clearInterval(t);
  }, [s?.downloading?.model]);
  const run = async (f: () => Promise<Status>) => { setBusy(true); try { setS(await f()); } catch (e) { onNotice(String((e as Error)?.message ?? e)); } finally { setBusy(false); } };
  if (!s) return null;
  const dl = s.downloading;
  return (
    <div className="safe-update offline-ai">
      <h3>AI offline (tanpa internet, tanpa Ollama)</h3>
      <p className="help">Model kecil yang jalan langsung di komputer ini. Dipakai hanya kalau internet atau AI cloud tidak bisa dipakai dan Ollama tidak ada. Jawabannya teks saja (tanpa membuka aplikasi atau mencari di web). Mesin berhenti sendiri setelah 10 menit tidak dipakai supaya RAM kembali lega.</p>
      {!s.supported && <p className="error">{s.reason}</p>}
      {s.supported && <>
        {s.models.map((m) => {
          const have = s.installed.includes(m.id);
          return (
            <div key={m.id} className="offline-model">
              <label className="checkbox">
                <input type="radio" name="offline-model" disabled={busy || !have} checked={s.enabled && s.model === m.id} onChange={() => void run(() => api.call<Status>('offlineSet', { enabled: true, model: m.id }))} />
                <strong>{m.label}</strong> · {m.approxMB.toLocaleString('id-ID')} MB · {m.note}
              </label>
              <div className="data-actions">
                {!have && !dl && <button disabled={busy} onClick={() => { if (window.confirm(`Unduh ${m.label} (sekitar ${m.approxMB.toLocaleString('id-ID')} MB) dari Hugging Face? Pakai Wi-Fi.`)) void run(() => api.call<Status>('offlineDownload', m.id)); }}>Unduh</button>}
                {have && <button disabled={busy} onClick={() => { if (window.confirm('Hapus model ini dari komputer?')) void run(() => api.call<Status>('offlineRemove', m.id)); }}>Hapus</button>}
              </div>
            </div>
          );
        })}
        {dl && <>
          <progress max={dl.total || 1} value={dl.done} />
          <p>Mengunduh {dl.model}: {mb(dl.done)} / {mb(dl.total)} MB</p>
          <button disabled={busy} onClick={() => void run(() => api.call<Status>('offlineCancel'))}>Batalkan unduhan</button>
        </>}
        {s.installed.length > 0 && <label className="checkbox"><input type="checkbox" disabled={busy} checked={s.enabled} onChange={(e) => void run(() => api.call<Status>('offlineSet', { enabled: e.target.checked }))} /> Pakai AI offline saat internet putus</label>}
        <p className="help">{s.running ? 'Mesin AI offline sedang jalan.' : s.enabled ? 'Siap. Mesin dinyalakan otomatis saat dibutuhkan.' : 'Belum aktif.'}</p>
        {s.error && <p className="error">{s.error}</p>}
      </>}
    </div>
  );
}
