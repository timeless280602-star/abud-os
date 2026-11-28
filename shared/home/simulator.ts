/**
 * Clearly labelled simulated home for tests and demos. Never presented as real-device verification:
 * provider is "simulator", `real` is false, and every UI/report shows "SIMULASI".
 */
import type { ActionRequest, Device } from './model';
import type { HomeAdapter, HomeScene } from './executor';

const L = (id: string, name: string, room: string, aliases: string[] = []): Device => ({
  id, name, room, aliases, category: 'light', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0,
  state: { on: false, brightness: 0 },
  actions: [{ name: 'power_on', risk: 'low' }, { name: 'power_off', risk: 'low' }, { name: 'set_brightness', risk: 'low', params: { brightness: { min: 1, max: 100, unit: '%' } } }],
});

export function sampleHome(): Device[] {
  return [
    L('sim:light.kamar', 'Lampu Kamar', 'Kamar Tidur · Lantai 2'),
    L('sim:light.ruang_tengah', 'Lampu Ruang Tengah', 'Ruang Tengah · Lantai 1'),
    L('sim:light.dekat_tv', 'Lampu Dekat TV', 'Ruang Tengah · Lantai 1', ['lampu dekat tv', 'lampu sebelah tv']),
    L('sim:light.teras', 'Lampu Teras', 'Teras · Lantai 1'),
    L('sim:light.kerja', 'Lampu Ruang Kerja', 'Ruang Kerja · Lantai 2'),
    { id: 'sim:sensor.daya_ac_kamar', name: 'Daya AC Kamar', room: 'Kamar Tidur · Lantai 2', aliases: [], category: 'sensor', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0, actions: [], state: { value: 640, unit: 'W', powerW: 640 } },
    { id: 'sim:sensor.daya_tv', name: 'Daya TV', room: 'Ruang Tengah · Lantai 1', aliases: [], category: 'sensor', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0, actions: [], state: { value: 95, unit: 'W', powerW: 95 } },
    { id: 'sim:sensor.energi_hari_ini', name: 'Energi Rumah Hari Ini', room: 'Rumah', aliases: [], category: 'sensor', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0, actions: [], state: { value: 4.2, unit: 'kWh', energyKwh: 4.2 } },
    { id: 'sim:climate.kamar', name: 'AC Kamar', room: 'Kamar Tidur · Lantai 2', aliases: [], category: 'climate', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0,
      state: { on: false, temperature: 25, hvacMode: 'off', currentTemperature: 29 },
      actions: [{ name: 'power_on', risk: 'moderate' }, { name: 'power_off', risk: 'moderate' }, { name: 'set_temperature', risk: 'moderate', params: { temperature: { min: 16, max: 30, step: 0.5, unit: '°C' } } }, { name: 'set_hvac_mode', risk: 'moderate', params: { mode: { options: ['off', 'cool', 'dry', 'fan_only', 'auto'] } } }] },
    { id: 'sim:tv.ruang_tengah', name: 'TV Ruang Tengah', room: 'Ruang Tengah · Lantai 1', aliases: [], category: 'tv', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0,
      state: { on: true, volume: 30, muted: false, source: 'HDMI 1' },
      actions: [{ name: 'power_on', risk: 'low' }, { name: 'power_off', risk: 'low' }, { name: 'set_volume', risk: 'low', params: { volume: { min: 0, max: 100 } } }, { name: 'mute', risk: 'low' }, { name: 'select_source', risk: 'low', params: { source: { options: ['HDMI 1', 'HDMI 2', 'Netflix', 'YouTube'] } } }] },
    { id: 'sim:lock.depan', name: 'Kunci Pintu Depan', room: 'Teras · Lantai 1', aliases: ['pintu depan'], category: 'lock', provider: 'simulator', available: true, evidence: 'reported', updatedAt: 0,
      state: { locked: true }, actions: [{ name: 'lock', risk: 'moderate' }, { name: 'unlock', risk: 'high' }] },
    { id: 'sim:cover.ruang_tengah', name: 'Gorden Ruang Tengah', room: 'Ruang Tengah · Lantai 1', aliases: [], category: 'cover', provider: 'simulator', available: false, evidence: 'unknown', updatedAt: 0,
      state: {}, actions: [{ name: 'open', risk: 'moderate' }, { name: 'close', risk: 'moderate' }] },
  ];
}

export function sampleScenes(): HomeScene[] {
  return [
    { id: 'movie', name: 'Mode Nonton Film', aliases: ['mode nonton', 'nonton film', 'movie mode'], steps: [
      { deviceId: 'sim:tv.ruang_tengah', action: 'power_on' }, { deviceId: 'sim:light.ruang_tengah', action: 'set_brightness', params: { brightness: 20 } },
      { deviceId: 'sim:light.dekat_tv', action: 'power_off' }, { deviceId: 'sim:cover.ruang_tengah', action: 'close' }] },
    { id: 'sleep', name: 'Mode Tidur', aliases: ['gw mau tidur', 'gue mau tidur', 'aku mau tidur', 'saya mau tidur', 'mau tidur', 'sleep mode'], steps: [
      { deviceId: 'sim:light.ruang_tengah', action: 'power_off' }, { deviceId: 'sim:light.dekat_tv', action: 'power_off' }, { deviceId: 'sim:tv.ruang_tengah', action: 'power_off' },
      { deviceId: 'sim:climate.kamar', action: 'set_temperature', params: { temperature: 25 } }, { deviceId: 'sim:light.kamar', action: 'set_brightness', params: { brightness: 5 } }] },
    { id: 'work', name: 'Mode Kerja', aliases: ['siapin ruang kerja', 'siapkan ruang kerja', 'work mode'], steps: [
      { deviceId: 'sim:light.kerja', action: 'set_brightness', params: { brightness: 90 } }] },
  ];
}

export class SimulatorAdapter implements HomeAdapter {
  readonly provider = 'simulator';
  readonly real = false;
  private devices: Device[];
  constructor(devices = sampleHome(), private now: () => number = Date.now) { this.devices = devices.map((d) => ({ ...d, state: { ...d.state }, updatedAt: now() })); }
  async list() { return this.devices.map((d) => ({ ...d, state: { ...d.state } })); }
  async read(id: string) { const d = this.devices.find((x) => x.id === id); return d && { ...d, state: { ...d.state } }; }
  async execute(device: Device, req: ActionRequest, p: Record<string, number | string | boolean>) {
    const d = this.devices.find((x) => x.id === device.id);
    if (!d || !d.available) throw Error('Perangkat simulasi tidak tersedia.');
    const s = d.state;
    switch (req.action) {
      case 'power_on': s.on = true; if (d.category === 'light' && !s.brightness) s.brightness = 100; if (d.category === 'climate') s.hvacMode = 'cool'; break;
      case 'power_off': s.on = false; if (d.category === 'climate') s.hvacMode = 'off'; break;
      case 'set_brightness': s.on = true; s.brightness = Number(p.brightness); break;
      case 'set_temperature': s.temperature = Number(p.temperature); break;
      case 'set_volume': s.volume = Number(p.volume); break;
      case 'mute': s.muted = Boolean(p.muted); break;
      case 'select_source': s.source = String(p.source); break;
      case 'lock': s.locked = true; break;
      case 'unlock': s.locked = false; break;
      case 'open': s.position = 100; break;
      case 'close': s.position = 0; break;
      default: throw Error('Aksi tidak didukung simulator.');
    }
    d.updatedAt = this.now();
  }
}
