import { useEffect, useRef, useState } from 'react';
import type { API } from '../shared/contracts';

/** Owner PIN prompt for high-risk household actions. The PIN goes straight to the main process. */
export function ReauthPrompt({ api }: { api: API }) {
  const [req, setReq] = useState<{ id: string; title: string; detail: string } | null>(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => api.subscribe((e) => {
    if (e.type !== 'reauth') return;
    if (e.done) setReq((r) => (r?.id === e.id ? null : r));
    else { setReq({ id: e.id, title: e.title, detail: e.detail }); setPin(''); setErr(''); }
  }), [api]);
  useEffect(() => { if (req) input.current?.focus(); }, [req]);
  if (!req) return null;
  const answer = async (value: string | null) => {
    const id = req.id; setReq(null); setPin('');
    try { await api.call('reauthAnswer', { id, pin: value }); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <div className="reauth-backdrop" role="dialog" aria-modal="true" aria-labelledby="reauth-title">
      <form className="reauth-card" onSubmit={(e) => { e.preventDefault(); void answer(pin); }}>
        <h2 id="reauth-title">PIN pemilik</h2>
        <p>Aksi berisiko tinggi: <b>{req.title}</b></p>
        <p className="help">{req.detail}</p>
        <label>Masukkan PIN untuk melanjutkan<input ref={input} type="password" inputMode="numeric" autoComplete="off" maxLength={12} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></label>
        {err && <p className="error" role="alert">{err}</p>}
        <div className="row"><button type="button" onClick={() => void answer(null)}>Batal</button><button disabled={pin.length < 6}>Verifikasi</button></div>
      </form>
    </div>
  );
}
