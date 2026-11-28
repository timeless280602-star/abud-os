import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { energySummary, formatEnergy, isEnergyQuestion } from '../shared/home/energy';
import { sampleHome } from '../shared/home/simulator';
import { mapEntity } from '../electron/home/home-assistant';
import { HomeService } from '../electron/home/service';

describe('energy from reported sensors only', () => {
  it('sums measured power and lists energy sensors, never estimating', () => {
    const s = energySummary(sampleHome());
    expect(s.totalW).toBe(735);
    expect(s.power.map((p) => p.name)).toEqual(['Daya AC Kamar', 'Daya TV']);
    expect(s.energy).toEqual([{ id: 'sim:sensor.energi_hari_ini', name: 'Energi Rumah Hari Ini', kwh: 4.2 }]);
    expect(formatEnergy(energySummary([]), 'x')).toMatch(/tidak menebak/);
  });
  it('recognises household energy questions, not general ones', () => {
    for (const q of ['berapa pemakaian listrik sekarang', 'cek daya rumah', 'konsumsi energi hari ini berapa']) expect(isEnergyQuestion(q)).toBe(true);
    for (const q of ['berapa watt charger iphone', 'apa itu daya listrik', 'energi kinetik itu apa']) expect(isEnergyQuestion(q)).toBe(false);
  });
  it('maps Home Assistant power and energy sensors with units', () => {
    const p = mapEntity({ entity_id: 'sensor.ac_power', state: '1.2', attributes: { device_class: 'power', unit_of_measurement: 'kW', friendly_name: 'AC power' } } as never);
    expect(p?.state.powerW).toBe(1200);
    const e = mapEntity({ entity_id: 'sensor.energy_today', state: '3500', attributes: { device_class: 'energy', unit_of_measurement: 'Wh', friendly_name: 'Energy' } } as never);
    expect(e?.state.energyKwh).toBe(3.5);
  });
  it('answers in chat on the labelled simulator', async () => {
    const h = new HomeService(join(mkdtempSync(join(tmpdir(), 'abud-en-')), 'h.bin'), { available: () => true, encrypt: (s: string) => Buffer.from(s), decrypt: (b: Buffer) => b.toString() });
    h.setSimulator(true);
    const out = await h.handle('berapa pemakaian listrik sekarang', 'chat', HomeService.OWNER, async () => true);
    expect(out).toMatch(/^\[SIMULASI/);
    expect(out).toMatch(/735 W dari 2 sensor/);
  });
});
