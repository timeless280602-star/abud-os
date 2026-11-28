/**
 * ABUD Home execution lifecycle: PLAN → AUTHORIZE → EXECUTE → OBSERVE → VERIFY.
 *
 * Adapters do the vendor work; this layer enforces the Safety Engine, then re-reads the device
 * and reports the strongest evidence it actually has (verified > reported > sent-unverified).
 */
import type { ActionOutcome, ActionRequest, Device, DeviceState } from './model';
import type { PlannedAction, Scene } from './nlu';
import { SafetyEngine, type HouseholdLimits, type Principal } from './policy';

export interface HomeAdapter {
  readonly provider: string;
  /** True when this adapter talks to real hardware/integrations (false for the simulator). */
  readonly real: boolean;
  list(signal?: AbortSignal): Promise<Device[]>;
  /** Dispatch the action. Resolves once the integration accepted it; throws on rejection. */
  execute(device: Device, req: ActionRequest, params: Record<string, number | string | boolean>, signal?: AbortSignal): Promise<void>;
  /** Fresh read of one device after an action. */
  read(deviceId: string, signal?: AbortSignal): Promise<Device | undefined>;
}

export interface HomeScene extends Scene { steps: PlannedAction[] }

/** reauth: the owner must prove presence with the owner PIN on the PC, not just click. */
export type Confirm = (prompt: { title: string; detail: string; risk: string; reauth?: boolean }) => Promise<boolean>;

/** What state should look like if the action took effect. */
export function expectedState(req: ActionRequest, params: Record<string, number | string | boolean>): Partial<DeviceState> | undefined {
  switch (req.action) {
    case 'power_on': return { on: true };
    case 'power_off': return { on: false };
    case 'set_brightness': return { on: true, brightness: Number(params.brightness) };
    case 'set_temperature': return { temperature: Number(params.temperature) };
    case 'set_volume': return { volume: Number(params.volume) };
    case 'mute': return { muted: Boolean(params.muted) };
    case 'open': return { position: 100 };
    case 'close': return { position: 0 };
    case 'lock': return { locked: true };
    case 'unlock': return { locked: false };
    default: return undefined;
  }
}

function matches(state: DeviceState, want: Partial<DeviceState>): boolean {
  return Object.entries(want).every(([k, v]) => {
    const got = state[k as keyof DeviceState];
    if (typeof v === 'number' && typeof got === 'number') return Math.abs(got - v) <= (k === 'brightness' || k === 'volume' ? 2 : 0.5);
    return got === v;
  });
}

let seq = 0;
export const commandId = (prefix = 'cmd') => `${prefix}-${Date.now().toString(36)}-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export class HomeExecutor {
  constructor(
    private adapter: HomeAdapter,
    private safety: SafetyEngine,
    private now: () => number = Date.now,
    private settle: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async run(plan: PlannedAction[], registry: Device[], who: Principal, limits: HouseholdLimits, origin: ActionRequest['origin'], confirm: Confirm, signal?: AbortSignal): Promise<ActionOutcome[]> {
    const out: ActionOutcome[] = [];
    for (const step of plan) {
      signal?.throwIfAborted();
      const device = registry.find((d) => d.id === step.deviceId);
      let params = { ...(step.params ?? {}) };
      // Relative volume is resolved against the last observed volume.
      let action = step.action;
      if (action === 'volume_step' && device && !device.actions.some((a) => a.name === 'volume_step') && typeof device.state.volume === 'number') {
        action = 'set_volume'; params = { volume: Math.max(0, Math.min(100, device.state.volume + Number(params.delta ?? 0))) };
      }
      const req: ActionRequest = { commandId: commandId(), deviceId: step.deviceId, action, params, issuedAt: this.now(), origin };
      const verdict = this.safety.evaluate(req, device, who, limits);
      if (!verdict.allow) { out.push({ commandId: req.commandId, deviceId: req.deviceId, action, status: 'rejected', detail: verdict.reason }); continue; }
      let verified = who;
      if (verdict.confirmation === 'reauth') {
        // Only a fresh owner PIN on the PC satisfies this; a voice command or a phone never does on its own.
        if (!(await confirm({ title: device!.name, detail: `${action} ${JSON.stringify(verdict.params)}`, risk: verdict.risk, reauth: true }))) {
          out.push({ commandId: req.commandId, deviceId: req.deviceId, action, status: 'rejected', detail: 'Aksi berisiko tinggi butuh PIN pemilik di PC. Tidak diverifikasi, jadi aksi tidak dijalankan.' }); continue;
        }
        verified = { ...who, reauthAgeS: 0 };
      } else if (verdict.confirmation === 'confirm' && !(await confirm({ title: device!.name, detail: `${action} ${JSON.stringify(verdict.params)}`, risk: verdict.risk }))) {
        out.push({ commandId: req.commandId, deviceId: req.deviceId, action, status: 'rejected', detail: 'Dibatalkan pengguna.' }); continue;
      }
      // Confirmation may take time: re-check staleness and availability right before dispatch.
      const recheck = this.safety.evaluate({ ...req, issuedAt: req.issuedAt }, device, verified, limits);
      if (!recheck.allow) { out.push({ commandId: req.commandId, deviceId: req.deviceId, action, status: 'rejected', detail: recheck.reason }); continue; }
      try {
        this.safety.commit(req, device!);
        await this.adapter.execute(device!, req, verdict.params, signal);
      } catch (e) {
        out.push({ commandId: req.commandId, deviceId: req.deviceId, action, status: 'failed', detail: e instanceof Error ? e.message : 'Integrasi menolak perintah.' });
        continue;
      }
      const want = expectedState(req, verdict.params);
      if (device!.oneWay || !want) {
        out.push({ commandId: req.commandId, deviceId: req.deviceId, action, status: 'sent-unverified', detail: device!.oneWay ? 'Perintah terkirim (perangkat satu arah, status tidak bisa dikonfirmasi).' : 'Perintah diterima integrasi; status hasil tidak dapat dibandingkan.' });
        continue;
      }
      // OBSERVE + VERIFY: poll briefly for the integration to report the new state.
      let fresh: Device | undefined;
      for (const wait of [300, 700, 1500]) {
        await this.settle(wait);
        signal?.throwIfAborted();
        fresh = await this.adapter.read(req.deviceId, signal).catch(() => undefined);
        if (fresh && matches(fresh.state, want)) break;
      }
      const ok = !!fresh && matches(fresh.state, want);
      const notes = verdict.notes.length ? ' ' + verdict.notes.join(' ') : '';
      out.push({
        commandId: req.commandId, deviceId: req.deviceId, action, state: fresh?.state,
        status: ok ? (fresh!.evidence === 'verified' ? 'verified' : 'reported') : 'sent-unverified',
        detail: (ok ? 'Status baru dilaporkan oleh ' + this.adapter.provider + '.' : 'Perintah diterima, tetapi status baru belum terlihat. Cek perangkatnya.') + notes,
      });
    }
    return out;
  }
}

export function describeOutcomes(outcomes: ActionOutcome[], registry: Device[], simulated: boolean): string {
  const label: Record<ActionOutcome['status'], string> = { verified: '✓ terverifikasi', reported: '✓ dilaporkan perangkat', 'sent-unverified': '• terkirim, belum terkonfirmasi', rejected: '✗ tidak dijalankan', failed: '✗ gagal', duplicate: '• duplikat diabaikan' };
  const lines = outcomes.map((o) => `${registry.find((d) => d.id === o.deviceId)?.name ?? o.deviceId}: ${label[o.status]}. ${o.detail}`);
  return (simulated ? '[SIMULASI · bukan perangkat nyata]\n' : '') + lines.join('\n');
}
