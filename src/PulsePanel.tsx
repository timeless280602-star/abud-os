import { useEffect, useState } from 'react';
import type { API } from '../shared/contracts';
import type { PulseSeries, PulseView } from '../shared/pulse';

const num = (n: number, d = 1) => n.toLocaleString('id-ID', { maximumFractionDigits: d });
const dur = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${num(ms / 1000)} dtk`);
const ago = (t?: number) => (t ? new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '');

/** One measure over the last minutes, with a hover readout. Single series, so the title names it (no legend). */
function Spark({ s, unit, label, max }: { s: PulseSeries; unit: string; label: string; max?: number }) {
  const [hover, setHover] = useState<number>();
  const w = 160, h = 36, n = s.points.length;
  // Bounded measures (CPU %, RAM) use their full scale; open-ended ones get 15% headroom above the peak.
  const top = max !== undefined ? Math.max(max, s.max, 1e-9) : Math.max(s.max * 1.15, 1e-9);
  const x = (i: number) => (n <= 1 ? w : (i / (n - 1)) * w), y = (v: number) => h - 2 - (v / top) * (h - 4);
  const pts = s.points.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const shown = hover !== undefined ? s.points[hover] : s.now;
  return (
    <div className="pulse-spark">
      <div className="pulse-value"><b>{num(shown)}</b> {unit}{hover !== undefined && <small> · titik {hover + 1} dari {n}</small>}</div>
      {n > 1 ? (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={`${label}: sekarang ${num(s.now)} ${unit}, rata-rata ${num(s.avg)}, tertinggi ${num(s.max)}`}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))))); }}
          onPointerLeave={() => setHover(undefined)}>
          <polyline points={pts} fill="none" stroke="var(--accent-soft)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          {hover !== undefined && <><line x1={x(hover)} x2={x(hover)} y1="0" y2={h} stroke="var(--line-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" /><circle cx={x(hover)} cy={y(s.points[hover])} r="3" fill="var(--accent-soft)" stroke="var(--surface-1, #0b0b0e)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></>}
        </svg>
      ) : <p className="help">Mengumpulkan data…</p>}
      <small className="pulse-sub">rata-rata {num(s.avg)} · tertinggi {num(s.max)}</small>
    </div>
  );
}

/**
 * PULSE: live CPU, free RAM, ABUD's own memory, AI speed and SENTINEL sites. Polls every 2 s only while
 * visible, so a closed panel or a hidden window costs nothing.
 */
export function PulsePanel({ api }: { api: API }) {
  const [v, setV] = useState<PulseView>();
  const [error, setError] = useState('');
  useEffect(() => {
    let stop = false;
    const tick = () => { if (document.visibilityState === 'visible') void api.call<PulseView>('pulse').then((x) => { if (!stop) { setV(x); setError(''); } }, (e) => !stop && setError(String(e?.message ?? e))); };
    tick();
    const t = setInterval(tick, 2000);
    return () => { stop = true; clearInterval(t); };
  }, [api]);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!v) return null;
  return (
    <div className="pulse" aria-label="Pulse: angka langsung">
      <h3>PULSE · langsung{v.windowSec > 0 ? ` · ${Math.round(v.windowSec / 60) || '<1'} menit terakhir` : ''}</h3>
      <div className="pulse-grid">
        <article><h4>CPU PC</h4><Spark s={v.cpu} unit="%" label="CPU PC" max={100} /></article>
        <article><h4>RAM bebas</h4><Spark s={v.freeRam} unit={`GiB dari ${num(v.freeRam.totalGiB)}`} label="RAM bebas" max={v.freeRam.totalGiB} /></article>
        <article><h4>Memori ABUD</h4><Spark s={v.app} unit="MB" label="Memori ABUD" /></article>
        <article>
          <h4>Kecepatan AI · 15 menit</h4>
          {v.ai.calls ? <>
            <div className="pulse-value"><b>{dur(v.ai.p50Ms)}</b> median</div>
            <small className="pulse-sub">p95 {dur(v.ai.p95Ms)} · {v.ai.calls} panggilan ({v.ai.local} lokal, {v.ai.cloud} cloud){v.ai.tokensPerSec ? ` · ${num(v.ai.tokensPerSec)} token/dtk` : ''} · terakhir {ago(v.ai.lastAt)}</small>
          </> : <p className="help">Belum ada panggilan AI dalam 15 menit terakhir.</p>}
        </article>
      </div>
      {v.sites.length > 0 && (
        <ul className="pulse-sites" aria-label="Situs yang dipantau SENTINEL">
          {v.sites.map((s, i) => {
            const state = !s.enabled ? 'paused' : s.ok === undefined ? 'unknown' : s.ok ? (s.certDays !== undefined && s.certDays <= 14 ? 'warn' : 'ok') : 'down';
            const text = { paused: 'dijeda', unknown: 'belum dicek', ok: 'aktif', warn: 'SSL hampir habis', down: 'tidak bisa diakses' }[state];
            const icon = { paused: '‖', unknown: '…', ok: '✓', warn: '!', down: '✗' }[state];
            return <li key={i} data-state={state}><span className="pulse-icon" aria-hidden="true">{icon}</span><b>{s.label}</b> <span>{text}{s.ok ? ` · ${s.ms} ms` : s.error ? ` · ${s.error}` : ''}{s.certDays !== undefined ? ` · SSL ${s.certDays} hari` : ''}</span></li>;
          })}
        </ul>
      )}
      <details className="pulse-table">
        <summary>Lihat angka</summary>
        <table className="usage-table">
          <thead><tr><th scope="col">Ukuran</th><th scope="col">Sekarang</th><th scope="col">Rata-rata</th><th scope="col">Tertinggi</th></tr></thead>
          <tbody>
            <tr><th scope="row">CPU PC (%)</th><td>{num(v.cpu.now)}</td><td>{num(v.cpu.avg)}</td><td>{num(v.cpu.max)}</td></tr>
            <tr><th scope="row">RAM bebas (GiB)</th><td>{num(v.freeRam.now)}</td><td>{num(v.freeRam.avg)}</td><td>{num(v.freeRam.max)}</td></tr>
            <tr><th scope="row">Memori ABUD (MB)</th><td>{num(v.app.now, 0)}</td><td>{num(v.app.avg, 0)}</td><td>{num(v.app.max, 0)}</td></tr>
          </tbody>
        </table>
      </details>
    </div>
  );
}
