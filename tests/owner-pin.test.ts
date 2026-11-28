import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OwnerPin } from '../electron/owner-pin';
import { HomeExecutor } from '../shared/home/executor';
import { SafetyEngine, type HouseholdLimits, type Principal } from '../shared/home/policy';
import { SimulatorAdapter } from '../shared/home/simulator';

const vault = { available: () => true, encrypt: (s: string) => Buffer.from('E:' + s), decrypt: (b: Buffer) => b.toString().slice(2) };
const fresh = (now = () => 1_000) => { const f = join(mkdtempSync(join(tmpdir(), 'abud-pin-')), 'pin.bin'); return { pin: new OwnerPin(f, vault, now), f }; };

describe('owner PIN', () => {
  it('stores only a salted scrypt hash and verifies', () => {
    const { pin, f } = fresh();
    expect(pin.configured).toBe(false);
    expect(pin.verify('482913')).toBe(false);
    pin.set('482913');
    expect(readFileSync(f, 'utf8')).not.toContain('482913');
    expect(pin.verify('482913')).toBe(true);
    expect(pin.verify('482914')).toBe(false);
  });
  it('rejects weak PINs and requires the current PIN to change', () => {
    const { pin } = fresh();
    for (const p of ['12345', '111111', '123456', '987654', 'abcdef']) expect(() => pin.set(p)).toThrow();
    pin.set('482913');
    expect(() => pin.set('730521')).toThrow(/PIN lama salah/);
    pin.set('730521', '482913');
    expect(pin.verify('730521')).toBe(true);
  });
  it('locks for five minutes after five wrong attempts, across instances', () => {
    let t = 1_000;
    const { pin, f } = fresh(() => t);
    pin.set('482913');
    for (let i = 0; i < 5; i++) expect(pin.verify('000001')).toBe(false);
    const again = new OwnerPin(f, vault, () => t);
    expect(() => again.verify('482913')).toThrow(/dikunci/);
    t += 5 * 60_000 + 1;
    expect(again.verify('482913')).toBe(true);
  });
});

describe('high-risk household actions need the PIN', () => {
  const owner: Principal = { id: 'owner', role: 'owner', remote: false };
  const limits: HouseholdLimits = { remoteEnabled: false };
  const unlock = async (origin: 'chat' | 'voice' | 'scene', confirm: (p: { reauth?: boolean }) => Promise<boolean>, who = owner) => {
    const sim = new SimulatorAdapter(), registry = await sim.list();
    const out = await new HomeExecutor(sim, new SafetyEngine(), Date.now, async () => {}).run([{ deviceId: 'sim:lock.depan', action: 'unlock' }], registry, who, limits, origin, confirm);
    return { out: out[0], locked: (await sim.read('sim:lock.depan'))!.state.locked };
  };
  it('unlocks only after a successful PIN, never on a plain click', async () => {
    const asked: boolean[] = [];
    expect(await unlock('chat', async (p) => { asked.push(!!p.reauth); return false; })).toMatchObject({ out: { status: 'rejected' }, locked: true });
    expect(asked).toEqual([true]);
    expect((await unlock('chat', async (p) => !!p.reauth)).locked).toBe(false);
  });
  it('a voice request still needs the PIN typed on the PC', async () => {
    const asked: boolean[] = [];
    const r = await unlock('voice', async (p) => { asked.push(!!p.reauth); return !!p.reauth; });
    expect(asked).toEqual([true]);
    expect(r.locked).toBe(false);
  });
  it('scenes and non-owner members can never unlock, even with a PIN', async () => {
    expect((await unlock('scene', async () => true)).locked).toBe(true);
    expect((await unlock('chat', async () => true, { id: 'm', role: 'member', remote: false })).locked).toBe(true);
  });
});
