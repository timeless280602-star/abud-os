/**
 * ABUD Home — device registry model and standard action contracts.
 *
 * Integration-neutral: adapters (Home Assistant, simulator, future Matter/MQTT) translate their
 * entities into these records. The Intelligence Core only ever sees this model, never vendor APIs.
 */

export type DeviceCategory =
  | 'light' | 'climate' | 'tv' | 'speaker' | 'switch' | 'plug' | 'fan' | 'cover' | 'lock'
  | 'camera' | 'alarm' | 'sensor' | 'vacuum' | 'appliance' | 'other';

export type ActionName =
  | 'power_on' | 'power_off' | 'toggle' | 'set_brightness' | 'set_color_temp' | 'set_color'
  | 'set_temperature' | 'set_hvac_mode' | 'set_fan_mode' | 'set_volume' | 'volume_step' | 'mute'
  | 'select_source' | 'play' | 'pause' | 'stop' | 'open' | 'close' | 'set_position'
  | 'lock' | 'unlock' | 'arm' | 'disarm' | 'view_camera' | 'start' | 'return_home';

/** low: lights, media volume, sensors · moderate: climate, covers, vacuum · high: locks, gates, alarms, cameras, heating/high-power. */
export type Risk = 'low' | 'moderate' | 'high';

/** How sure we are about a state value. Never upgrade 'requested' to 'reported' without evidence. */
export type StateEvidence = 'requested' | 'reported' | 'verified' | 'estimated' | 'unknown';

export interface ParamSpec { min?: number; max?: number; step?: number; unit?: string; options?: string[] }

export interface DeviceAction { name: ActionName; params?: Record<string, ParamSpec>; risk: Risk }

export interface DeviceState {
  on?: boolean;
  brightness?: number; // 0..100
  temperature?: number; // target, °C
  currentTemperature?: number;
  hvacMode?: string;
  volume?: number; // 0..100
  muted?: boolean;
  source?: string;
  position?: number; // 0..100
  locked?: boolean;
  value?: number | string; // sensors
  unit?: string;
  powerW?: number; // measured power, only when the device reports it
  energyKwh?: number; // cumulative/period energy from an energy sensor, as reported
}

export interface Device {
  id: string; // adapter-scoped stable id, e.g. "ha:light.kamar"
  name: string;
  aliases: string[];
  category: DeviceCategory;
  room?: string;
  provider: string; // 'home-assistant' | 'simulator' | ...
  manufacturer?: string;
  model?: string;
  actions: DeviceAction[];
  state: DeviceState;
  evidence: StateEvidence;
  available: boolean;
  updatedAt: number; // ms epoch of last observation
  /** One-way devices (IR blasters) cannot confirm state changes. */
  oneWay?: boolean;
}

export interface ActionRequest {
  commandId: string; // idempotency key: same id never executes twice
  deviceId: string;
  action: ActionName;
  params?: Record<string, number | string | boolean>;
  issuedAt: number;
  origin: 'chat' | 'voice' | 'scene' | 'routine' | 'remote' | 'dashboard';
}

export interface ActionOutcome {
  commandId: string;
  deviceId: string;
  action: ActionName;
  status: 'verified' | 'reported' | 'sent-unverified' | 'rejected' | 'failed' | 'duplicate';
  detail: string;
  state?: DeviceState;
}

/** Baseline risk per action; adapters may raise but never lower it. */
export function baseRisk(category: DeviceCategory, action: ActionName): Risk {
  if (['unlock', 'disarm', 'view_camera'].includes(action)) return 'high';
  if (category === 'lock' || category === 'alarm' || category === 'camera') return action === 'lock' || action === 'arm' ? 'moderate' : 'high';
  if (category === 'cover' && /garage|gerbang|gate/i.test(action)) return 'high';
  if (category === 'appliance' && (action === 'power_on' || action === 'start')) return 'high';
  if (category === 'climate' || category === 'cover' || category === 'vacuum' || category === 'fan') return 'moderate';
  return 'low';
}

export function maxRisk(a: Risk, b: Risk): Risk {
  const o = { low: 0, moderate: 1, high: 2 } as const;
  return o[a] >= o[b] ? a : b;
}

export const CATEGORY_LABEL: Record<DeviceCategory, string> = {
  light: 'Lampu', climate: 'AC / iklim', tv: 'TV', speaker: 'Speaker', switch: 'Saklar', plug: 'Stopkontak pintar',
  fan: 'Kipas', cover: 'Tirai / gorden', lock: 'Kunci pintu', camera: 'Kamera', alarm: 'Alarm', sensor: 'Sensor',
  vacuum: 'Robot vacuum', appliance: 'Peralatan', other: 'Lainnya',
};
