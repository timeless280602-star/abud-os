import { useEffect, useRef, useState } from 'react';
import type { API } from '../shared/contracts';
import { enrollVoice, type VoicePrint } from '../shared/speaker';
import { AudioEngine } from './audio';

/** Decode any recording the browser can play to 16 kHz mono samples. */
export async function decode16k(bytes: Uint8Array): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const buf = await ctx.decodeAudioData(Uint8Array.from(bytes).buffer);
  if (buf.sampleRate === 16000 && buf.numberOfChannels === 1) return buf.getChannelData(0).slice();
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0).slice();
}

const LINES = ['"Halo ABUD, ini suara saya."', '"Tolong bukakan aplikasi dan putar musik."', '"Hari ini saya mau menyelesaikan pekerjaan."'];

/** RC30 (VOI-22): record three short samples so hands-free mode can ignore other people's voices. */
export function VoicePrintPanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const [print, setPrint] = useState<VoicePrint | null>();
  const [clips, setClips] = useState<Float32Array[]>([]);
  const [busy, setBusy] = useState(false);
  const engine = useRef<AudioEngine | undefined>(undefined);
  useEffect(() => { void api.call<VoicePrint | null>('voicePrintGet').then(setPrint).catch(() => setPrint(null)); return () => engine.current?.stop(); }, [api]);
  const record = async () => {
    setBusy(true);
    try {
      engine.current ??= new AudioEngine(() => {});
      const e = engine.current;
      const r = await e.record('', () => { setTimeout(() => e.finishRecording(), 4000); });
      const next = [...clips, await decode16k(r.bytes)];
      if (next.length < 3) { setClips(next); return; }
      const p = enrollVoice(next);
      await api.call('voicePrintSave', p);
      setPrint(p); setClips([]);
      onNotice('Suara kamu tersimpan. Nyalakan "Hanya dengar suara saya" supaya mode hands-free mengabaikan suara orang lain.');
    } catch (err) { setClips([]); onNotice(String((err as Error)?.message ?? err)); }
    finally { setBusy(false); }
  };
  return (
    <div className="safe-update voice-print">
      <h3>Kenali suara saya</h3>
      <p className="help">Rekam 3 contoh suara (masing-masing 4 detik). Dipakai di mode hands-free untuk mengabaikan suara orang lain atau TV. Ini perkiraan dari warna suara, bukan kunci keamanan, dan semuanya disimpan hanya di perangkat ini.</p>
      {print ? <p>Suara pemilik tersimpan ({print.clips} contoh).</p> : <p>Belum ada suara pemilik.</p>}
      <div className="data-actions">
        <button disabled={busy} onClick={() => void record()}>{busy ? 'Merekam 4 detik… bacakan ' + LINES[clips.length] : print ? `Rekam ulang (contoh ${clips.length + 1}/3)` : `Rekam contoh ${clips.length + 1}/3`}</button>
        {print && <button disabled={busy} onClick={() => void api.call('voicePrintClear').then(() => { setPrint(null); onNotice('Suara pemilik dihapus.'); })}>Hapus suara saya</button>}
      </div>
    </div>
  );
}
