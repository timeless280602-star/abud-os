import { useEffect, useRef, useState } from 'react';
import type { API } from '../shared/contracts';
import type { CameraMode } from '../shared/camera';

/** One PNG frame from the live preview, at most 1280 px wide. */
function grab(video: HTMLVideoElement): string {
  const w = Math.min(1280, video.videoWidth || 640), h = Math.round(w * ((video.videoHeight || 480) / (video.videoWidth || 640)));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(video, 0, 0, w, h);
  return c.toDataURL('image/png');
}

/** RC33 (VIS-07): the camera turns on only while this panel's button is used, and turns off right after. */
export function CameraPanel({ api, enabled, onNotice }: { api: API; enabled: boolean; onNotice: (s: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); };
  useEffect(() => stop, []);
  const start = async () => {
    try {
      await api.call('cameraArm');
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play(); }
      setLive(true); setAnswer('');
    } catch (e) { stop(); onNotice('Kamera tidak bisa dibuka: ' + String((e as Error)?.message ?? e)); }
  };
  const ask = async (mode: CameraMode) => {
    const v = video.current;
    if (!v || !live) return;
    setBusy(true);
    try {
      const frames = [grab(v)];
      if (mode === 'watch') for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 2000)); frames.push(grab(v)); }
      stop();
      setAnswer('Membaca…');
      setAnswer(await api.call<string>('cameraAsk', { mode, question, frames }));
    } catch (e) { setAnswer(''); onNotice(String((e as Error)?.message ?? e)); }
    finally { stop(); setBusy(false); }
  };
  if (!enabled) return <p className="help">Kamera mati. Nyalakan "Izinkan kamera" di atas untuk memotret dan bertanya ke ABUD.</p>;
  return (
    <div className="camera-panel">
      <video ref={video} muted playsInline style={{ width: '100%', maxWidth: 360, display: live ? 'block' : 'none', borderRadius: 8 }} />
      <input placeholder="Pertanyaan (opsional), mis. ini obat apa? / berapa totalnya?" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} />
      <div className="row">
        {!live && <button disabled={busy} onClick={start}>Nyalakan kamera</button>}
        {live && <>
          <button disabled={busy} onClick={() => ask('describe')}>Foto & jelaskan</button>
          <button disabled={busy} onClick={() => ask('read')}>Foto & baca tulisan</button>
          <button disabled={busy} onClick={() => ask('watch')}>Amati 4 detik</button>
          <button disabled={busy} onClick={stop}>Matikan</button>
        </>}
      </div>
      {answer && <pre className="help" style={{ whiteSpace: 'pre-wrap' }}>{answer}</pre>}
      <p className="help">Foto dibaca di komputer ini saja (model vision Ollama lokal, atau OCR bawaan Windows/macOS bila tidak ada) dan tidak disimpan. Kamera mati otomatis setelah foto diambil.</p>
    </div>
  );
}
