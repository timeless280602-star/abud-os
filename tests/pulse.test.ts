import { describe, expect, it } from 'vitest';
import { buildPulse, PulseRecorder, PULSE_MAX_SAMPLES } from '../shared/pulse';
import type { UsageEntry } from '../shared/usage';

const s = (at: number, cpu = 10) => ({ at, cpu, freeRamGiB: 3, appMB: 400 });

describe('PulseRecorder', () => {
  it('rate-limits, caps the buffer and drops invalid samples', () => {
    const r = new PulseRecorder();
    expect(r.add(s(0))).toBe(true);
    expect(r.add(s(1000))).toBe(false);
    expect(r.add({ ...s(2000), cpu: NaN })).toBe(false);
    for (let i = 1; i <= PULSE_MAX_SAMPLES + 10; i++) r.add(s(i * 2000));
    expect(r.list((PULSE_MAX_SAMPLES + 10) * 2000)).toHaveLength(PULSE_MAX_SAMPLES);
  });
  it('starts a fresh line after the panel was closed for over a minute', () => {
    const r = new PulseRecorder();
    r.add(s(0)); r.add(s(2000)); r.add(s(200000)); r.add(s(202000));
    expect(r.list(203000).map((x) => x.at)).toEqual([200000, 202000]);
    expect(r.list(400000)).toEqual([]);
  });
});

describe('buildPulse', () => {
  const usage: UsageEntry[] = [
    { at: 990000, provider: 'ollama', model: 'q', input: 10, output: 100, ms: 2000 },
    { at: 995000, provider: 'router', model: 'c', input: 10, output: 300, ms: 1000 },
    { at: 996000, provider: 'groq', model: 'g', input: 10, output: 50, ms: 4000, estimated: true },
    { at: 10000, provider: 'groq', model: 'old', input: 1, output: 1, ms: 99999 },
  ];
  it('summarises samples and the last 15 minutes of measured AI calls', () => {
    const v = buildPulse({ now: 1_000_000, samples: [s(994000, 20), s(996000, 60), s(998000, 40)], totalRamGiB: 8, usage, sites: [{ label: 'x.id', ok: true, ms: 50, enabled: true }] });
    expect(v.cpu).toEqual({ now: 40, avg: 40, max: 60, points: [20, 60, 40] });
    expect(v.windowSec).toBe(4);
    expect(v.freeRam.totalGiB).toBe(8);
    expect(v.ai).toMatchObject({ calls: 3, p50Ms: 2000, p95Ms: 4000, local: 1, cloud: 2, lastAt: 996000 });
    expect(v.ai.tokensPerSec).toBe(133.3); // (100 + 300) / 3 s, estimated call left out
    expect(v.sites).toHaveLength(1);
  });
  it('is empty but valid with no data', () => {
    const v = buildPulse({ now: 0, samples: [], totalRamGiB: 8, usage: [], sites: [] });
    expect(v.cpu.points).toEqual([]); expect(v.ai.calls).toBe(0); expect(v.ai.lastAt).toBeUndefined(); expect(v.windowSec).toBe(0);
  });
});
