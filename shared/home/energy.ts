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

/** Cost from the owner's own tariff (Rp per kWh); undefined when no tariff is set. Never a guess. */
export function energyCost(s: EnergySummary, tariffRpPerKwh: number) {
  if (!(tariffRpPerKwh > 0)) return undefined;
  const r = (x: number) => Math.round(x);
  return { perHourNow: r(s.totalW / 1000 * tariffRpPerKwh), energy: s.energy.map((e) => ({ id: e.id, name: e.name, rp: r(e.kwh * tariffRpPerKwh) })) };
}
const rp = (n: number) => 'Rp' + n.toLocaleString('id-ID');
export function formatEnergy(s: EnergySummary, source: string, tariffRpPerKwh = 0): string {
  if (!s.power.length && !s.energy.length) return 'Belum ada sensor daya atau energi yang melaporkan data. ABUD tidak menebak pemakaian listrik tanpa sensor.';
  const lines: string[] = [];
  if (s.power.length) {
    lines.push(`Daya terukur sekarang: ${s.totalW.toLocaleString('id-ID')} W dari ${s.power.length} sensor.`);
    for (const p of s.power.slice(0, 8)) lines.push(`• ${p.name}${p.room ? ' (' + p.room + ')' : ''}: ${p.w.toLocaleString('id-ID')} W`);
  }
  for (const e of s.energy) lines.push(`• ${e.name}: ${e.kwh.toLocaleString('id-ID')} kWh`);
  const cost = energyCost(s, tariffRpPerKwh);
  if (cost) {
    if (s.power.length) lines.push(`Kalau daya ini bertahan satu jam: sekitar ${rp(cost.perHourNow)}.`);
    for (const e of cost.energy) lines.push(`• ${e.name}: sekitar ${rp(e.rp)}`);
    lines.push(`Biaya dihitung dari tarif yang kamu isi (${rp(tariffRpPerKwh)}/kWh), belum termasuk pajak atau biaya beban.`);
  } else if (s.power.length || s.energy.length) lines.push('Isi tarif listrik di Pengaturan → Personalisasi untuk melihat perkiraan biaya dalam rupiah.');
  if (s.stale.length) lines.push(`Tidak terhubung: ${s.stale.join(', ')}.`);
  lines.push(`Hanya perangkat yang punya sensor yang dihitung. Sumber: ${source}.`);
  return lines.join('\n');
}
