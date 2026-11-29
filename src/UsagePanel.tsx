import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';
import type { UsageReport, UsageTotals } from '../shared/usage';

const n = (x: number) => x.toLocaleString('id-ID');
const sec = (ms: number) => (ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' s';
const PROVIDER: Record<string, string> = { groq: 'Groq Free', ollama: 'Ollama lokal', jan: 'Jan lokal', router: '9Router' };

/** F25: token use, time and free-tier headroom per provider and model, with plain suggestions. */
export function UsagePanel({ api }: { api: API }) {
  const [r, setR] = useState<UsageReport>();
  const [error, setError] = useState('');
  const load = () => api.call<UsageReport>('usageReport').then((x) => { setR(x); setError(''); }, (e) => setError(String(e?.message ?? e)));
  useEffect(() => { void load(); const t = setInterval(() => void load(), 15000); return () => clearInterval(t); }, []);
  const row = (label: string, t: UsageTotals) => (
    <tr key={label}><th scope="row">{label}</th><td>{n(t.calls)}</td><td>{n(t.input)}</td><td>{n(t.output)}</td><td>{n(t.cached)}</td><td>{sec(t.ms)}</td></tr>
  );
  return (
    <div className="usage-panel">
      <h3>Pemakaian AI</h3>
      <p className="help">Biaya Rp0: ABUD hanya memakai Groq Free tier dan model lokal, tanpa top-up. Tabel ini mencatat token dan waktu di PC ini saja. Bisa juga ditanya di chat: "pemakaian AI hari ini".</p>
      {error && <p className="error" role="alert">{error}</p>}
      {r && <>
        {r.quota && <p role="status">Sisa kuota Groq: {r.quota.tokensRemaining !== undefined ? n(r.quota.tokensRemaining) + ' token' : '?'}, {r.quota.requestsRemaining !== undefined ? n(r.quota.requestsRemaining) + ' request' : '?'}{r.quota.resetsInMs ? `, pulih dalam ${sec(r.quota.resetsInMs)}` : ''}.</p>}
        <table className="usage-table">
          <thead><tr><th scope="col">Periode</th><th scope="col">Panggilan</th><th scope="col">Token masuk</th><th scope="col">Token keluar</th><th scope="col">Dari cache</th><th scope="col">Waktu</th></tr></thead>
          <tbody>{row('Hari ini', r.today)}{row('7 hari', r.week)}</tbody>
        </table>
        {r.byModel.length > 0 && <table className="usage-table">
          <thead><tr><th scope="col">Model (7 hari)</th><th scope="col">Panggilan</th><th scope="col">Token masuk</th><th scope="col">Token keluar</th><th scope="col">Dari cache</th><th scope="col">Waktu</th></tr></thead>
          <tbody>{r.byModel.map((m) => row(`${m.model} · ${PROVIDER[m.provider] ?? m.provider}`, m.totals))}</tbody>
        </table>}
        <p>Porsi cloud minggu ini: {Math.round(r.cloudShare * 100)}%.</p>
        {r.tips.length > 0 && <ul className="usage-tips">{r.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
        <button type="button" className="link" onClick={() => void api.call('usageClear').then(load)}>Hapus catatan pemakaian</button>
      </>}
    </div>
  );
}
