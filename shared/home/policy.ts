/**
 * Physical Action Safety Engine.
 *
 * Deterministic: the model may *propose* an ActionRequest, but only this layer decides whether it runs.
 * Checks, in order: duplicate, staleness, device availability, capability, role/room/device scope,
 * parameter ranges + household limits, equipment protection (compressor cycling), and the
 * confirmation level required for the action's risk and origin.
 */
import { baseRisk, maxRisk, type ActionRequest, type Device, type Risk } from './model';

export type Role = 'owner' | 'admin' | 'member' | 'guest' | 'restricted' | 'temporary';

export interface Principal {
  id: string;
  role: Role;
  /** Rooms this principal may control; undefined = all rooms allowed by role. */
  rooms?: string[];
  /** Explicit per-device allow list (overrides rooms when present). */
  devices?: string[];
  remote: boolean; // command arrives from outside the home network
  /** Seconds since the principal last re-authenticated on a trusted device (PIN/OS prompt). */
  reauthAgeS?: number;
}

export interface HouseholdLimits {
  /** Allowed AC target range, e.g. {min:20,max:28}. */
  climate?: { min: number; max: number };
  /** Max media volume (0..100) for e.g. night time. */
  maxVolume?: number;
  /** Devices that automation and remote commands must never touch. */
  excluded?: string[];
  /** Remote control allowed at all for this household. Local Only households set false. */
  remoteEnabled: boolean;
}

export type Confirmation = 'none' | 'confirm' | 'reauth';
export type Verdict =
  | { allow: true; risk: Risk; confirmation: Confirmation; params: Record<string, number | string | boolean>; notes: string[] }
  | { allow: false; risk: Risk; reason: string };

const ROLE_MAX_RISK: Record<Role, Risk | 'none'> = {
  owner: 'high', admin: 'high', member: 'moderate', guest: 'low', restricted: 'low', temporary: 'low',
};
/** Stale command expiry: older requests are dropped instead of replayed after an outage. */
export const STALE_MS: Record<Risk, number> = { low: 120_000, moderate: 60_000, high: 30_000 };
/** Minimum time between AC power cycles to protect the compressor. */
export const COMPRESSOR_MIN_MS = 3 * 60_000;
const RISK_ORDER = { low: 0, moderate: 1, high: 2 } as const;

export class SafetyEngine {
  private seen = new Map<string, number>();
  private lastPower = new Map<string, number>();
  constructor(private now: () => number = Date.now) {}

  evaluate(req: ActionRequest, device: Device | undefined, who: Principal, limits: HouseholdLimits): Verdict {
    const t = this.now();
    for (const [id, at] of this.seen) if (t - at > 10 * 60_000) this.seen.delete(id);
    if (!device) return { allow: false, risk: 'low', reason: 'Perangkat tidak ditemukan di registri.' };
    const spec = device.actions.find((a) => a.name === req.action);
    const risk = maxRisk(spec?.risk ?? 'low', baseRisk(device.category, req.action));
    if (this.seen.has(req.commandId)) return { allow: false, risk, reason: 'Perintah yang sama sudah diproses (duplikat diabaikan).' };
    if (t - req.issuedAt > STALE_MS[risk] || req.issuedAt - t > 5_000) return { allow: false, risk, reason: 'Perintah sudah kedaluwarsa dan tidak dijalankan ulang. Ulangi perintahnya bila masih perlu.' };
    if (!device.available) return { allow: false, risk, reason: `${device.name} sedang tidak terhubung.` };
    if (!spec) return { allow: false, risk, reason: `${device.name} tidak mendukung aksi ini.` };
    if (limits.excluded?.includes(device.id) && req.origin !== 'dashboard' && req.origin !== 'chat' && req.origin !== 'voice') return { allow: false, risk, reason: `${device.name} dikecualikan dari otomasi.` };

    // Scope: role ceiling, room and device allow lists, remote policy.
    const ceiling = ROLE_MAX_RISK[who.role];
    if (ceiling === 'none' || RISK_ORDER[risk] > RISK_ORDER[ceiling]) return { allow: false, risk, reason: 'Peran kamu tidak diizinkan menjalankan aksi ini.' };
    if (who.devices ? !who.devices.includes(device.id) : who.rooms && (!device.room || !who.rooms.includes(device.room))) return { allow: false, risk, reason: `Tidak ada izin untuk ${device.name}.` };
    if (who.remote && !limits.remoteEnabled) return { allow: false, risk, reason: 'Kontrol jarak jauh dimatikan untuk rumah ini (Local Only).' };
    if (who.remote && risk === 'high' && who.role !== 'owner') return { allow: false, risk, reason: 'Aksi berisiko tinggi dari jarak jauh hanya untuk pemilik rumah.' };

    // Parameters: declared range, then household limits (clamped values are reported, never silent).
    const notes: string[] = [];
    const params: Record<string, number | string | boolean> = { ...(req.params ?? {}) };
    for (const [key, p] of Object.entries(spec.params ?? {})) {
      const v = params[key];
      if (v === undefined) continue;
      if (p.options && !p.options.includes(String(v))) return { allow: false, risk, reason: `Nilai ${key} "${v}" tidak didukung (${p.options.join(', ')}).` };
      if (typeof v === 'number') {
        if (!Number.isFinite(v)) return { allow: false, risk, reason: `Nilai ${key} tidak valid.` };
        if ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max)) return { allow: false, risk, reason: `${key} ${v}${p.unit ?? ''} di luar rentang perangkat (${p.min}–${p.max}${p.unit ?? ''}).` };
      }
    }
    if (req.action === 'set_temperature' && typeof params.temperature === 'number' && limits.climate) {
      const { min, max } = limits.climate;
      if (params.temperature < min || params.temperature > max) return { allow: false, risk, reason: `Suhu ${params.temperature}°C di luar batas rumah (${min}–${max}°C). Ubah batasnya di pengaturan rumah bila perlu.` };
    }
    if (req.action === 'set_volume' && typeof params.volume === 'number' && limits.maxVolume !== undefined && params.volume > limits.maxVolume) {
      notes.push(`Volume dibatasi ke ${limits.maxVolume} sesuai aturan rumah.`);
      params.volume = limits.maxVolume;
    }

    // Equipment protection: no rapid AC power cycling.
    if (device.category === 'climate' && (req.action === 'power_on' || req.action === 'power_off' || req.action === 'toggle')) {
      const last = this.lastPower.get(device.id);
      if (last !== undefined && t - last < COMPRESSOR_MIN_MS) {
        const wait = Math.ceil((COMPRESSOR_MIN_MS - (t - last)) / 1000);
        return { allow: false, risk, reason: `AC baru saja dinyalakan/dimatikan. Tunggu ${wait} detik untuk melindungi kompresor.` };
      }
    }

    // Confirmation level: high risk always needs fresh re-authentication; voice/remote alone is never enough.
    let confirmation: Confirmation = 'none';
    if (risk === 'high') confirmation = who.reauthAgeS !== undefined && who.reauthAgeS < 120 && req.origin !== 'voice' ? 'confirm' : 'reauth';
    else if (risk === 'moderate' && (req.origin === 'remote' || req.origin === 'routine') && who.role !== 'owner') confirmation = 'confirm';
    if (risk === 'high' && (req.origin === 'scene' || req.origin === 'routine')) return { allow: false, risk, reason: 'Aksi berisiko tinggi tidak boleh dijalankan otomatis oleh scene atau rutinitas.' };
    return { allow: true, risk, confirmation, params, notes };
  }

  /** Call once the command is actually dispatched, so duplicates and compressor cycling are tracked. */
  commit(req: ActionRequest, device: Device) {
    const t = this.now();
    this.seen.set(req.commandId, t);
    if (device.category === 'climate' && (req.action === 'power_on' || req.action === 'power_off' || req.action === 'toggle')) this.lastPower.set(device.id, t);
  }
}

/** What a caller may do with ABUD Home: read status and/or act as a principal. */
export interface HomeAccess { read: boolean; principal?: Principal }

/**
 * Trusted-device permissions to a household principal. home:high → admin (high risk still needs
 * confirmation on the PC, which a phone cannot give), home:moderate → member, home:low → restricted.
 * A device on the home LAN is local; one coming through the overlay VPN is remote.
 */
export function accessForDevice(d: { id: string; permissions: readonly string[] }, remote: boolean): HomeAccess {
  const p = new Set(d.permissions);
  const role: Role | undefined = p.has('home:high') ? 'admin' : p.has('home:moderate') ? 'member' : p.has('home:low') ? 'restricted' : undefined;
  return { read: p.has('home:read') || !!role, principal: role && { id: 'device:' + d.id, role, remote } };
}
