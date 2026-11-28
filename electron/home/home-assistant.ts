/**
 * Home Assistant adapter (REST API, long-lived access token).
 *
 * Uses only documented endpoints: GET /api/, GET /api/states, GET /api/states/<id>,
 * POST /api/services/<domain>/<service>, POST /api/template (area names).
 * Maps HA entities onto ABUD's device model and exposes only actions the entity supports.
 * The token is passed in by the caller (stored encrypted) and is never logged.
 */
import type { ActionRequest, Device, DeviceAction, DeviceCategory, DeviceState, ParamSpec } from '../../shared/home/model';
import type { HomeAdapter } from '../../shared/home/executor';

type HAState = { entity_id: string; state: string; attributes: Record<string, unknown>; last_updated?: string };
type Transport = typeof fetch;

/** Allow https anywhere, http only on loopback / private LAN / .local hosts (HA's default). */
export function validateHaUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw Error('Alamat Home Assistant tidak valid. Contoh: http://homeassistant.local:8123'); }
  if (u.username || u.password) throw Error('Jangan sertakan username/password di alamat.');
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw Error('Gunakan http:// atau https://.');
  const h = u.hostname;
  const lan = h === 'localhost' || h.endsWith('.local') || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^\[?(?:fd|fc)/i.test(h);
  if (u.protocol === 'http:' && !lan) throw Error('Untuk alamat di internet wajib https:// agar token tidak terkirim tanpa enkripsi.');
  return u.origin;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : undefined);

// HA supported_features bit flags (from HA core entity feature enums).
const LIGHT_BRIGHTNESS_MODES = new Set(['brightness', 'color_temp', 'hs', 'xy', 'rgb', 'rgbw', 'rgbww', 'white']);
const MP = { VOLUME_SET: 4, VOLUME_MUTE: 8, TURN_ON: 128, TURN_OFF: 256, VOLUME_STEP: 1024, SELECT_SOURCE: 2048, STOP: 4096, PLAY: 16384, PAUSE: 1 };
const CLIMATE = { TARGET_TEMPERATURE: 1, FAN_MODE: 8, TURN_OFF: 128, TURN_ON: 256 };
const COVER = { OPEN: 1, CLOSE: 2, SET_POSITION: 4 };

export function mapEntity(s: HAState, area?: string | null): Device | undefined {
  const [domain] = s.entity_id.split('.');
  const a = s.attributes ?? {};
  const name = typeof a.friendly_name === 'string' ? a.friendly_name : s.entity_id;
  const f = num(a.supported_features) ?? 0;
  const unavailable = s.state === 'unavailable' || s.state === 'unknown';
  const actions: DeviceAction[] = [];
  const state: DeviceState = {};
  let category: DeviceCategory;
  const add = (n: DeviceAction['name'], risk: DeviceAction['risk'], params?: Record<string, ParamSpec>) => actions.push(params ? { name: n, risk, params } : { name: n, risk });
  switch (domain) {
    case 'light': {
      category = 'light'; state.on = s.state === 'on';
      const b = num(a.brightness); if (b !== undefined) state.brightness = Math.round((b / 255) * 100); else if (s.state === 'off') state.brightness = 0;
      add('power_on', 'low'); add('power_off', 'low'); add('toggle', 'low');
      if ((strs(a.supported_color_modes) ?? []).some((m) => LIGHT_BRIGHTNESS_MODES.has(m))) add('set_brightness', 'low', { brightness: { min: 1, max: 100, unit: '%' } });
      break;
    }
    case 'climate': {
      category = 'climate'; state.hvacMode = s.state; state.on = s.state !== 'off';
      state.temperature = num(a.temperature); state.currentTemperature = num(a.current_temperature);
      const modes = strs(a.hvac_modes) ?? [];
      if (f & CLIMATE.TURN_ON || modes.length > 1) add('power_on', 'moderate');
      if (f & CLIMATE.TURN_OFF || modes.includes('off')) add('power_off', 'moderate');
      if (f & CLIMATE.TARGET_TEMPERATURE) add('set_temperature', 'moderate', { temperature: { min: num(a.min_temp) ?? 16, max: num(a.max_temp) ?? 30, step: num(a.target_temp_step) ?? 0.5, unit: '°C' } });
      if (modes.length) add('set_hvac_mode', 'moderate', { mode: { options: modes } });
      if (f & CLIMATE.FAN_MODE && strs(a.fan_modes)) add('set_fan_mode', 'moderate', { fan_mode: { options: strs(a.fan_modes)! } });
      break;
    }
    case 'media_player': {
      category = a.device_class === 'tv' || /\b(?:tv|televisi)\b/i.test(name) ? 'tv' : 'speaker';
      state.on = !['off', 'standby', 'unavailable'].includes(s.state);
      const v = num(a.volume_level); if (v !== undefined) state.volume = Math.round(v * 100);
      if (typeof a.is_volume_muted === 'boolean') state.muted = a.is_volume_muted;
      if (typeof a.source === 'string') state.source = a.source;
      if (f & MP.TURN_ON) add('power_on', 'low'); if (f & MP.TURN_OFF) add('power_off', 'low');
      if (f & MP.VOLUME_SET) add('set_volume', 'low', { volume: { min: 0, max: 100 } });
      if (f & MP.VOLUME_STEP) add('volume_step', 'low');
      if (f & MP.VOLUME_MUTE) add('mute', 'low');
      if (f & MP.SELECT_SOURCE && strs(a.source_list)) add('select_source', 'low', { source: { options: strs(a.source_list)! } });
      if (f & MP.PLAY) add('play', 'low'); if (f & MP.PAUSE) add('pause', 'low'); if (f & MP.STOP) add('stop', 'low');
      break;
    }
    case 'switch': case 'fan': case 'input_boolean': {
      category = domain === 'fan' ? 'fan' : a.device_class === 'outlet' ? 'plug' : 'switch'; state.on = s.state === 'on';
      // Generic switches may drive heaters or other high-power loads: moderate by default.
      add('power_on', 'moderate'); add('power_off', 'low');
      break;
    }
    case 'cover': {
      category = 'cover'; const p = num(a.current_position); state.position = p ?? (s.state === 'open' ? 100 : s.state === 'closed' ? 0 : undefined);
      const gate = a.device_class === 'garage' || a.device_class === 'gate' || a.device_class === 'door';
      if (f & COVER.OPEN) add('open', gate ? 'high' : 'moderate'); if (f & COVER.CLOSE) add('close', 'moderate');
      if (f & COVER.SET_POSITION) add('set_position', gate ? 'high' : 'moderate', { position: { min: 0, max: 100, unit: '%' } });
      break;
    }
    case 'lock': category = 'lock'; state.locked = s.state === 'locked'; add('lock', 'moderate'); add('unlock', 'high'); break;
    case 'alarm_control_panel': category = 'alarm'; add('arm', 'moderate'); add('disarm', 'high'); break;
    case 'camera': category = 'camera'; add('view_camera', 'high'); break;
    case 'vacuum': category = 'vacuum'; add('start', 'moderate'); add('return_home', 'low'); break;
    case 'sensor': case 'binary_sensor': {
      category = 'sensor';
      const v = Number(s.state); state.value = Number.isFinite(v) && s.state.trim() !== '' ? v : s.state;
      if (typeof a.unit_of_measurement === 'string') state.unit = a.unit_of_measurement;
      if (a.device_class === 'power' && typeof state.value === 'number') state.powerW = state.unit === 'kW' ? state.value * 1000 : state.value;
      if (a.device_class === 'energy' && typeof state.value === 'number') state.energyKwh = state.unit === 'Wh' ? state.value / 1000 : state.unit === 'MWh' ? state.value * 1000 : state.value;
      break;
    }
    default: return undefined;
  }
  return {
    id: 'ha:' + s.entity_id, name, aliases: [], category, room: area ?? undefined, provider: 'home-assistant',
    actions, state, evidence: unavailable ? 'unknown' : 'reported', available: !unavailable,
    updatedAt: s.last_updated ? Date.parse(s.last_updated) || Date.now() : Date.now(),
  };
}

/** Which HA service implements an ABUD action, with its data payload. */
export function serviceFor(device: Device, req: ActionRequest, p: Record<string, number | string | boolean>): { domain: string; service: string; data: Record<string, unknown> } {
  const entity_id = device.id.replace(/^ha:/, '');
  const domain = entity_id.split('.')[0];
  const d = (service: string, extra: Record<string, unknown> = {}, dom = domain) => ({ domain: dom, service, data: { entity_id, ...extra } });
  switch (req.action) {
    case 'power_on': return d('turn_on');
    case 'power_off': return d('turn_off');
    case 'toggle': return d('toggle');
    case 'set_brightness': return d('turn_on', { brightness_pct: Number(p.brightness) });
    case 'set_temperature': return d('set_temperature', { temperature: Number(p.temperature) });
    case 'set_hvac_mode': return d('set_hvac_mode', { hvac_mode: String(p.mode) });
    case 'set_fan_mode': return d('set_fan_mode', { fan_mode: String(p.fan_mode) });
    case 'set_volume': return d('volume_set', { volume_level: Math.max(0, Math.min(1, Number(p.volume) / 100)) });
    case 'volume_step': return d(Number(p.delta ?? 0) < 0 ? 'volume_down' : 'volume_up');
    case 'mute': return d('volume_mute', { is_volume_muted: Boolean(p.muted ?? true) });
    case 'select_source': return d('select_source', { source: String(p.source) });
    case 'play': return d('media_play'); case 'pause': return d('media_pause'); case 'stop': return d('media_stop');
    case 'open': return d('open_cover'); case 'close': return d('close_cover');
    case 'set_position': return d('set_cover_position', { position: Number(p.position) });
    case 'lock': return d('lock'); case 'unlock': return d('unlock');
    case 'start': return d('start'); case 'return_home': return d('return_to_base');
    default: throw Error('Aksi ini belum didukung adapter Home Assistant.');
  }
}

export class HomeAssistantAdapter implements HomeAdapter {
  readonly provider = 'home-assistant';
  readonly real = true;
  private areas = new Map<string, string>();
  constructor(private base: string, private token: string, private transport: Transport = fetch) { this.base = validateHaUrl(base); }

  private async req(path: string, init: RequestInit = {}, signal?: AbortSignal) {
    const r = await this.transport(this.base + path, {
      ...init, redirect: 'error',
      headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
    });
    if (r.status === 401) throw Error('Token Home Assistant ditolak. Buat long-lived access token baru di profil Home Assistant.');
    if (!r.ok) throw Error(`Home Assistant menjawab ${r.status}.`);
    return r;
  }

  async ping(signal?: AbortSignal): Promise<string> {
    const j = (await (await this.req('/api/', {}, signal)).json()) as { message?: string };
    return typeof j.message === 'string' ? j.message : 'API running.';
  }

  private async loadAreas(ids: string[], signal?: AbortSignal) {
    if (!ids.length) return;
    try {
      const template = '{{ ' + JSON.stringify(ids.slice(0, 2000)) + ' | map("area_name") | list | tojson }}';
      const r = await this.req('/api/template', { method: 'POST', body: JSON.stringify({ template }) }, signal);
      const names = JSON.parse(await r.text()) as unknown;
      if (Array.isArray(names)) ids.forEach((id, i) => { const n = names[i]; if (typeof n === 'string' && n) this.areas.set(id, n); });
    } catch { /* areas are optional: devices still work without rooms */ }
  }

  async list(signal?: AbortSignal): Promise<Device[]> {
    const states = (await (await this.req('/api/states', {}, signal)).json()) as HAState[];
    if (!Array.isArray(states)) throw Error('Respons Home Assistant tidak valid.');
    const valid = states.filter((s) => s && typeof s.entity_id === 'string' && typeof s.state === 'string').slice(0, 3000);
    if (!this.areas.size) await this.loadAreas(valid.map((s) => s.entity_id), signal);
    return valid.map((s) => mapEntity(s, this.areas.get(s.entity_id))).filter((d): d is Device => !!d);
  }

  async read(deviceId: string, signal?: AbortSignal): Promise<Device | undefined> {
    const id = deviceId.replace(/^ha:/, '');
    if (!/^[a-z_]+\.[a-z0-9_]+$/.test(id)) return undefined;
    const s = (await (await this.req('/api/states/' + id, {}, signal)).json()) as HAState;
    return mapEntity(s, this.areas.get(id));
  }

  async execute(device: Device, req: ActionRequest, params: Record<string, number | string | boolean>, signal?: AbortSignal) {
    const { domain, service, data } = serviceFor(device, req, params);
    if (!/^[a-z_]+$/.test(domain) || !/^[a-z_]+$/.test(service)) throw Error('Layanan tidak valid.');
    await this.req(`/api/services/${domain}/${service}`, { method: 'POST', body: JSON.stringify(data) }, signal);
  }
}
