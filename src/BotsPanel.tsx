import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';

type Row = { configured: boolean; paired: boolean; ownerName: string; running: boolean; error: string };
type Status = { telegram: Row; discord: Row; code: string | null; secure: boolean };
const NAMES = { telegram: 'Telegram', discord: 'Discord' } as const;
const HOW = {
  telegram: 'Di Telegram, chat @BotFather → /newbot → salin token di sini. Lalu buka bot kamu dan kirim: /start KODE',
  discord: 'Discord Developer Portal → New Application → Bot → Reset Token, nyalakan "Message Content Intent", salin token. Undang bot ke server mana pun (atau tambahkan sebagai aplikasi), lalu kirim DM ke bot: pair KODE',
} as const;

/** RC34 (SKL-07): pair a Telegram or Discord bot so the owner can chat with ABUD from there. */
export function BotsPanel({ api, onNotice }: { api: API; onNotice: (s: string) => void }) {
  const [s, setS] = useState<Status | null>(null);
  const [tokens, setTokens] = useState({ telegram: '', discord: '' });
  const refresh = () => void api.call<Status>('botStatus').then(setS).catch(() => setS(null));
  useEffect(() => { refresh(); const t = setInterval(refresh, 5000); return () => clearInterval(t); }, [api]);
  const run = async (f: () => Promise<Status>) => { try { setS(await f()); } catch (e) { onNotice(String((e as Error)?.message ?? e)); } };
  if (!s) return null;
  return (
    <div className="bots-panel">
      <h3>Bot chat (Telegram / Discord)</h3>
      <p className="help">Ngobrol dengan ABUD dari Telegram atau Discord. Bot terhubung keluar dari komputer ini (tanpa server, tanpa biaya) dan hanya menjawab akun yang memasangkan kode. Tindakan berisiko tetap minta persetujuan di layar PC. Komputer harus menyala dan ABUD terbuka.</p>
      {!s.secure && <p className="help">Penyimpanan aman OS tidak tersedia, jadi token tidak bisa disimpan.</p>}
      {s.code && <p><b>Kode pasangan: {s.code}</b> (berlaku 10 menit, sekali pakai)</p>}
      {(['telegram', 'discord'] as const).map((k) => {
        const r = s[k];
        return (
          <div key={k} className="bot-row">
            <b>{NAMES[k]}</b>{' '}
            {r.configured ? (r.paired ? `terhubung ke ${r.ownerName || 'akun kamu'}` : 'menunggu kode pasangan') : 'belum diatur'}
            {r.configured && (r.running ? ' · berjalan' : ' · berhenti')}
            {r.error && <span className="warn"> · {r.error}</span>}
            <p className="help">{HOW[k]}</p>
            {!r.configured && <div className="row">
              <input type="password" autoComplete="off" placeholder={`Token bot ${NAMES[k]}`} value={tokens[k]} maxLength={200} onChange={(e) => setTokens({ ...tokens, [k]: e.target.value })} />
              <button disabled={!tokens[k].trim()} onClick={() => void run(async () => { const r2 = await api.call<Status>('botSet', { kind: k, token: tokens[k] }); setTokens({ ...tokens, [k]: '' }); return r2; })}>Simpan & buat kode</button>
            </div>}
            {r.configured && <div className="row">
              <button onClick={() => void run(() => api.call<Status>('botPairCode'))}>Kode baru (pasangkan ulang)</button>
              <button onClick={() => void run(() => api.call<Status>('botForget', k))}>Lupakan bot</button>
            </div>}
          </div>
        );
      })}
      <p className="help">WhatsApp belum didukung: API resminya butuh server publik dan akun bisnis Meta, dan cara tidak resmi bisa membuat nomor diblokir.</p>
    </div>
  );
}
