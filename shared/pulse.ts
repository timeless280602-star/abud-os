/**
 * PULSE (roadmap P3): live numbers for Mission Control. The main process records one sample per request
 * (at most one every 1.5 s) only while the panel asks, so nothing runs in the background when it is
 * closed. AI speed comes from the existing usage ledger (measured times, not estimates); sites come from
 * SENTINEL's latest checks.
 */
import type { UsageEntry } from './usage';

export interface PulseSample { at: number; cpu: number; freeRamGiB: number; appMB: number }
export interface PulseSite { label: string; ok?: boolean; ms?: number; certDays?: number; error?: string; at?: number; enabled: boolean }
export interface PulseSeries { now: number; avg: number; max: number; points: number[] }
export interface PulseView {
  at: number; windowSec: number;
  cpu: PulseSeries; freeRam: PulseSeries & { totalGiB: number }; app: PulseSeries;
  ai: { calls: number; p50Ms: number; p95Ms: number; tokensPerSec: number; local: number; cloud: number; lastAt?: number };
  sites: PulseSite[];
}

export const PULSE_MAX_SAMPLES = 120, PULSE_MIN_GAP_MS = 1500, PULSE_AI_WINDOW_MS = 15 * 60000;

export class PulseRecorder {
  private samples: PulseSample[] = [];
  /** Adds a sample unless the last one is too recent. Returns whether it was added. */
  add(s: PulseSample): boolean {
    const last = this.samples.at(-1);
    if (last && s.at - last.at < PULSE_MIN_GAP_MS) return false;
    if (![s.cpu, s.freeRamGiB, s.appMB].every(Number.isFinite)) return false;
    this.samples.push(s);
    if (this.samples.length > PULSE_MAX_SAMPLES) this.samples.splice(0, this.samples.length - PULSE_MAX_SAMPLES);
    return true;
  }
  /** A gap longer than a minute (panel closed) starts a fresh line instead of joining old and new. */
  list(now: number): PulseSample[] {
    const out: PulseSample[] = [];
    for (let i = this.samples.length - 1; i >= 0; i--) { const s = this.samples[i], next = out[0]?.at ?? now; if (next - s.at > 60000) break; out.unshift(s); }
    return out;
  }
  clear() { this.samples = []; }
}

const LOCAL: ReadonlySet<string> = new Set(['ollama', 'jan']);
const round1 = (n: number) => Math.round(n * 10) / 10;
function series(v: number[]): PulseSeries {
  if (!v.length) return { now: 0, avg: 0, max: 0, points: [] };
  return { now: round1(v.at(-1)!), avg: round1(v.reduce((a, b) => a + b, 0) / v.length), max: round1(Math.max(...v)), points: v.map(round1) };
}
const pct = (sorted: number[], p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);

export function buildPulse(i: { now: number; samples: PulseSample[]; totalRamGiB: number; usage: UsageEntry[]; sites: PulseSite[] }): PulseView {
  const s = i.samples;
  const recent = i.usage.filter((u) => u.at >= i.now - PULSE_AI_WINDOW_MS && u.at <= i.now && Number.isFinite(u.ms) && u.ms > 0);
  const ms = recent.map((u) => u.ms).sort((a, b) => a - b);
  const outTok = recent.filter((u) => !u.estimated).reduce((a, u) => a + u.output, 0), outMs = recent.filter((u) => !u.estimated).reduce((a, u) => a + u.ms, 0);
  return {
    at: i.now, windowSec: s.length > 1 ? Math.round((s.at(-1)!.at - s[0].at) / 1000) : 0,
    cpu: series(s.map((x) => x.cpu)),
    freeRam: { ...series(s.map((x) => x.freeRamGiB)), totalGiB: round1(i.totalRamGiB) },
    app: series(s.map((x) => x.appMB)),
    ai: { calls: recent.length, p50Ms: pct(ms, 0.5), p95Ms: pct(ms, 0.95), tokensPerSec: outMs > 0 ? round1(outTok / (outMs / 1000)) : 0, local: recent.filter((u) => LOCAL.has(u.provider)).length, cloud: recent.filter((u) => !LOCAL.has(u.provider)).length, ...(recent.length ? { lastAt: Math.max(...recent.map((u) => u.at)) } : {}) },
    sites: i.sites.slice(0, 20),
  };
}
