/**
 * Energy view built only from what the home's sensors report. Devices without a power sensor are
 * not estimated: the summary says how many readings it is based on instead of guessing.
 */
import type { Device } from './model';

export interface EnergySummary {
  totalW: number; power: { id: string; name: string; room?: string; w: number }[];
  energy: { id: string; name: string; kwh: number }[]; stale: string[]; at: number;
}
export function energySummary(devices: Device[], now = Date.now()): EnergySummary {
  const power = devices.filter((d) => d.available && typeof d.state.powerW === 'number' && Number.isFinite(d.state.powerW) && d.state.powerW >= 0)
    .map((d) => ({ id: d.id, name: d.name, room: d.room, w: Math.round(d.state.powerW!) })).sort((a, b) => b.w - a.w);
  const energy = devices.filter((d) => d.available && typeof d.state.energyKwh === 'number' && Number.isFinite(d.state.energyKwh))
    .map((d) => ({ id: d.id, name: d.name, kwh: Math.round(d.state.energyKwh! * 100) / 100 }));
  const stale = devices.filter((d) => !d.available && (d.state.powerW !== undefined || d.state.energyKwh !== undefined)).map((d) => d.name);
  return { totalW: power.reduce((s, p) => s + p.w, 0), power, energy, stale, at: now };
}
/** Household energy questions only ("pemakaian listrik rumah", "daya rumah sekarang berapa"), not general physics. */
export const isEnergyQuestion = (t: string) =>
  /\b(?:pemakaian|konsumsi|penggunaan|pakai) (?:listrik|daya|energi)\b/i.test(t) ||
  (/\b(?:listrik|daya|watt|energi|kwh)\b/i.test(t) && /\b(?:rumah|di rumah|home)\b/i.test(t));

export function formatEnergy(s: EnergySummary, source: string): string {
  if (!s.power.length && !s.energy.length) return 'Belum ada sensor daya atau energi yang melaporkan data. ABUD tidak menebak pemakaian listrik tanpa sensor.';
  const lines: string[] = [];
  if (s.power.length) {
    lines.push(`Daya terukur sekarang: ${s.totalW.toLocaleString('id-ID')} W dari ${s.power.length} sensor.`);
    for (const p of s.power.slice(0, 8)) lines.push(`• ${p.name}${p.room ? ' (' + p.room + ')' : ''}: ${p.w.toLocaleString('id-ID')} W`);
  }
  for (const e of s.energy) lines.push(`• ${e.name}: ${e.kwh.toLocaleString('id-ID')} kWh`);
  if (s.stale.length) lines.push(`Tidak terhubung: ${s.stale.join(', ')}.`);
  lines.push(`Hanya perangkat yang punya sensor yang dihitung. Sumber: ${source}.`);
  return lines.join('\n');
}
