import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './design/tokens.css';
import './styles.css';
import type { API, State } from '../shared/contracts';
import { ApprovalBar } from './ApprovalCenter';

const api = (window as unknown as { abud?: API }).abud;
const LABEL: Record<State, string> = { idle: 'Siap', listening: 'Mendengarkan', transcribing: 'Menyalin suara', thinking: 'Berpikir', speaking: 'Berbicara', executing: 'Menjalankan', error: 'Ada masalah' };
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Mini mode (roadmap P4): ask ABUD from a small always-on-top window; everything else stays in the main window. */
function Mini() {
  const [state, setState] = useState<State>('idle');
  const [locked, setLocked] = useState(false);
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('Tanya apa saja. Jendela ini selalu di atas.');
  const [busy, setBusy] = useState(false);
  const chat = useRef<string | null>(null);
  const streamed = useRef('');
  useEffect(() => {
    if (!api) return;
    void api.call<{ state: State; locked: boolean; chatId: string | null }>('miniStatus').then((s) => { setState(s.state); setLocked(s.locked); chat.current = s.chatId; }).catch(() => undefined);
    return api.subscribe((e) => {
      if (e.type === 'state') setState(e.state);
      if (e.type === 'delta' && (!chat.current || e.chatId === chat.current)) { streamed.current += e.text; setAnswer(streamed.current); }
    });
  }, []);
  const ask = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    const q = text.trim(); if (!q || !api || busy) return;
    setBusy(true); setText(''); streamed.current = ''; setAnswer('…');
    try { const r = await api.call<{ chatId: string; text: string }>('miniAsk', { text: q }); chat.current = r.chatId; setAnswer(r.text || streamed.current || 'Selesai.'); }
    catch (e) { setAnswer(msg(e)); }
    finally { setBusy(false); }
  };
  const call = (m: string) => void api?.call(m).catch((e) => setAnswer(msg(e)));
  const emergency = async () => { try { const v = await api!.call<{ locked: boolean }>('emergencyStop'); setLocked(v.locked); setAnswer('EMERGENCY STOP aktif. Lanjutkan dari jendela penuh ABUD.'); } catch (e) { setAnswer(msg(e)); } };
  return (
    <main className="mini-shell" data-state={state}>
      <header className="mini-head">
        <span className="mini-orb" aria-hidden="true" />
        <strong>ABUD</strong>
        <span className="mini-state" role="status">{locked ? 'Terkunci' : LABEL[state]}</span>
        <button type="button" title="Buka jendela penuh" aria-label="Buka jendela penuh" onClick={() => call('miniOpenMain')}>⤢</button>
        <button type="button" title="Tutup mode mini" aria-label="Tutup mode mini" onClick={() => call('miniClose')}>✕</button>
      </header>
      <p className="mini-answer" aria-live="polite">{answer}</p>
      <form className="mini-form" onSubmit={(e) => void ask(e)}>
        <input aria-label="Tanya ABUD" value={text} maxLength={4000} disabled={locked} placeholder={locked ? 'Terkunci (Emergency Stop)' : 'Tanya ABUD…'} onChange={(e) => setText(e.target.value)} autoFocus />
        {busy ? <button type="button" onClick={() => call('stop')}>Stop</button> : <button type="submit" className="primary" disabled={!text.trim() || locked}>Kirim</button>}
      </form>
      <button type="button" className="mini-emergency" onClick={() => void emergency()}>EMERGENCY STOP</button>
      {api && <ApprovalBar api={api} />}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Mini /></React.StrictMode>);
