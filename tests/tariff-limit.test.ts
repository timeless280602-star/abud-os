import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { energyCost, energySummary, formatEnergy } from '../shared/home/energy';
import { GroqHybrid } from '../electron/groq-hybrid';
import { GroqCooldown } from '../electron/smart-router';
import type { Device } from '../shared/home/model';

const dev = (id: string, state: Device['state']): Device => ({ id, name: id, room: 'R', aliases: [], category: 'sensor', provider: 'simulator', available: true, state, actions: [] } as unknown as Device);
describe('electricity tariff (D4-23-007)', () => {
  it('turns measured power and energy into rupiah only when a tariff is set', () => {
    const s = energySummary([dev('AC', { powerW: 800 }), dev('Kulkas', { powerW: 200 }), dev('Meter', { energyKwh: 5 })]);
    expect(energyCost(s, 0)).toBeUndefined();
    expect(energyCost(s, 1444.7)).toEqual({ perHourNow: 1445, energy: [{ id: 'Meter', name: 'Meter', rp: 7224 }] });
    expect(formatEnergy(s, 'sim', 1444.7)).toMatch(/sekitar Rp1\.445/);
    expect(formatEnergy(s, 'sim')).toMatch(/Isi tarif listrik/);
  });
});
describe('daily Groq limit (D3-16-009)', () => {
  it('a reached cap is the first reason not to call Groq', async () => {
    const h = new GroqHybrid(new GroqCooldown(join(mkdtempSync(join(tmpdir(), 'abud-cap-')), 'c.json')));
    expect(h.reason(100)).toBe('');
    h.dailyLimit = () => 'Batas harian Groq (5 panggilan) tercapai; memakai model lokal';
    expect(h.reason(100)).toMatch(/Batas harian/);
    const r = await h.attempt('key', [{ role: 'user', content: 'halo' }], 'halo', new AbortController().signal);
    expect(r.reason).toMatch(/Batas harian/);
  });
});
