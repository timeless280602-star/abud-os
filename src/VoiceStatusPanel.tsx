import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Engine = { kind: 'fish' | 'local'; model: string; label: string; paid: boolean };
type View = { engine: Engine; last?: { ok: boolean; at: string; ms: number; engine: Engine; reason?: string }; warning: string };

/** Shows which voice model ABUD speaks with right now and what happened the last time it spoke. */
export function VoiceStatusPanel({ api, saved }: { api: API; saved: string }) {
  const [v, setV] = useState<View>();
  const load = () => api.call<View>('voiceStatus').then(setV, () => undefined);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [saved]);
  if (!v) return null;
  const when = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="voice-status" role="status" aria-label="Status suara">
      <p><strong>Suara aktif:</strong> {v.engine.label} <code>{v.engine.model}</code>{v.engine.paid ? ' · memakai kredit akun Fish' : ' · tanpa biaya'}</p>
      {v.last && (v.last.ok
        ? <p className="ok">Terakhir berbicara {when(v.last.at)} dengan {v.last.engine.model} ({(v.last.ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} s).</p>
        : <p className="error">Gagal {when(v.last.at)} ({v.last.engine.model}): {v.last.reason}</p>)}
      {v.warning && <p className="notice">{v.warning}</p>}
      <p className="help">Kalau model yang dipilih gagal, ABUD diam dan menampilkan alasannya di sini. ABUD tidak pindah ke model berbayar atau model lain tanpa kamu pilih.</p>
    </div>
  );
}
