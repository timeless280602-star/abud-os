import { describe, expect, it } from 'vitest';
import { parseHomeCommand } from '../shared/home/nlu';
import { SafetyEngine, type Principal, type HouseholdLimits, COMPRESSOR_MIN_MS } from '../shared/home/policy';
import { HomeExecutor, describeOutcomes } from '../shared/home/executor';
import { SimulatorAdapter, sampleHome, sampleScenes } from '../shared/home/simulator';
import type { ActionRequest } from '../shared/home/model';

const devices = sampleHome();
const scenes = sampleScenes();
const owner: Principal = { id: 'bara', role: 'owner', remote: false };
const limits: HouseholdLimits = { remoteEnabled: true, climate: { min: 18, max: 28 }, maxVolume: 60 };
const parse = (t: string) => parseHomeCommand(t, devices, scenes);
const acts = (t: string) => { const r = parse(t); if (r?.kind !== 'actions') throw Error(t + ' → ' + JSON.stringify(r)); return r.actions; };

describe('household command understanding (registry-grounded)', () => {
  it('resolves device, room and action from informal Indonesian', () => {
    expect(acts('Bud, nyalain AC kamar')).toEqual([{ deviceId: 'sim:climate.kamar', action: 'power_on' }]);
    expect(acts('Atur AC ke 24 derajat')).toEqual([{ deviceId: 'sim:climate.kamar', action: 'set_temperature', params: { temperature: 24 } }]);
    expect(acts('Matikan TV ruang tengah')).toEqual([{ deviceId: 'sim:tv.ruang_tengah', action: 'power_off' }]);
    expect(acts('Tolong kecilin volume TV')).toEqual([{ deviceId: 'sim:tv.ruang_tengah', action: 'volume_step', params: { delta: -10 } }]);
    expect(acts('nyalain lampu yang dekat TV')).toEqual([{ deviceId: 'sim:light.dekat_tv', action: 'power_on' }]);
  });
  it('handles groups, floors and relative brightness', () => {
    expect(acts('Nyalain semua lampu lantai satu').map((a) => a.deviceId).sort()).toEqual(['sim:light.dekat_tv', 'sim:light.ruang_tengah', 'sim:light.teras']);
    const dev = [...devices]; dev[0] = { ...dev[0], state: { on: true, brightness: 80 } };
    expect(parseHomeCommand('bikin lampu kamar lebih redup', dev)).toMatchObject({ kind: 'actions', actions: [{ deviceId: 'sim:light.kamar', action: 'set_brightness', params: { brightness: 55 } }] });
    expect(parseHomeCommand('AC kamar lebih dingin dong', devices)).toMatchObject({ kind: 'actions', actions: [{ params: { temperature: 24 } }] });
  });
  it('asks which one instead of guessing', () => {
    const r = parse('nyalain lampu');
    expect(r?.kind).toBe('clarify');
  });
  it('recognises scenes, status queries and refuses to run conditional automations now', () => {
    expect(parse('Aktifin mode nonton film')).toMatchObject({ kind: 'scene', sceneId: 'movie' });
    expect(parse('Gw mau tidur')).toMatchObject({ kind: 'scene', sceneId: 'sleep' });
    expect(parse('Siapin ruang kerja gw')).toMatchObject({ kind: 'scene', sceneId: 'work' });
    expect(parse('Coba cek perangkat rumah yang masih nyala')).toMatchObject({ kind: 'query', filter: 'on' });
    expect(parse('Nyalain lampu teras kalau sudah gelap')?.kind).toBe('unsupported');
  });
  it('ignores non-household requests', () => {
    for (const t of ['nyalain musik dong', 'matikan komputer', 'apa itu lampu LED', 'bikin laporan penjualan', 'stop', 'kirim email ke andi']) expect(parse(t)).toBeUndefined();
  });
});

describe('physical action safety engine', () => {
  let t = 1_000_000;
  const req = (o: Partial<ActionRequest>): ActionRequest => ({ commandId: 'c' + Math.random(), deviceId: 'sim:light.kamar', action: 'power_on', issuedAt: t, origin: 'chat', ...o });
  const dev = (id: string) => devices.find((d) => d.id === id);
  it('rejects duplicates, stale commands, unavailable devices and unsupported actions', () => {
    const s = new SafetyEngine(() => t);
    const r = req({});
    expect(s.evaluate(r, dev(r.deviceId), owner, limits).allow).toBe(true);
    s.commit(r, dev(r.deviceId)!);
    expect(s.evaluate(r, dev(r.deviceId), owner, limits)).toMatchObject({ allow: false, reason: expect.stringMatching(/duplikat/) });
    expect(s.evaluate(req({ issuedAt: t - 10 * 60_000 }), dev('sim:light.kamar'), owner, limits)).toMatchObject({ allow: false, reason: expect.stringMatching(/kedaluwarsa/) });
    expect(s.evaluate(req({ deviceId: 'sim:cover.ruang_tengah', action: 'close' }), dev('sim:cover.ruang_tengah'), owner, limits)).toMatchObject({ allow: false, reason: expect.stringMatching(/tidak terhubung/) });
    expect(s.evaluate(req({ action: 'unlock' }), dev('sim:light.kamar'), owner, limits)).toMatchObject({ allow: false, reason: expect.stringMatching(/tidak mendukung/) });
  });
  it('enforces ranges, household climate limits and clamps volume with a note', () => {
    const s = new SafetyEngine(() => t);
    expect(s.evaluate(req({ deviceId: 'sim:climate.kamar', action: 'set_temperature', params: { temperature: 14 } }), dev('sim:climate.kamar'), owner, limits).allow).toBe(false);
    expect(s.evaluate(req({ deviceId: 'sim:climate.kamar', action: 'set_temperature', params: { temperature: 29 } }), dev('sim:climate.kamar'), owner, limits)).toMatchObject({ allow: false, reason: expect.stringMatching(/batas rumah/) });
    const v = s.evaluate(req({ deviceId: 'sim:tv.ruang_tengah', action: 'set_volume', params: { volume: 90 } }), dev('sim:tv.ruang_tengah'), owner, limits);
    expect(v).toMatchObject({ allow: true, params: { volume: 60 } });
  });
  it('guests cannot touch moderate/high risk devices or rooms outside their scope', () => {
    const s = new SafetyEngine(() => t);
    const guest: Principal = { id: 'tamu', role: 'guest', rooms: ['Kamar Tidur · Lantai 2'], remote: false };
    expect(s.evaluate(req({}), dev('sim:light.kamar'), guest, limits).allow).toBe(true);
    expect(s.evaluate(req({ deviceId: 'sim:light.teras' }), dev('sim:light.teras'), guest, limits).allow).toBe(false);
    expect(s.evaluate(req({ deviceId: 'sim:climate.kamar' }), dev('sim:climate.kamar'), guest, limits).allow).toBe(false);
  });
  it('unlocking always needs re-authentication, never voice alone, never from a scene', () => {
    const s = new SafetyEngine(() => t);
    const unlock = (o: Partial<ActionRequest>, who = owner) => s.evaluate(req({ deviceId: 'sim:lock.depan', action: 'unlock', ...o }), dev('sim:lock.depan'), who, limits);
    expect(unlock({})).toMatchObject({ allow: true, confirmation: 'reauth', risk: 'high' });
    expect(unlock({ origin: 'voice' }, { ...owner, reauthAgeS: 10 })).toMatchObject({ confirmation: 'reauth' });
    expect(unlock({}, { ...owner, reauthAgeS: 10 })).toMatchObject({ confirmation: 'confirm' });
    expect(unlock({ origin: 'scene' }).allow).toBe(false);
    expect(unlock({}, { id: 'm', role: 'member', remote: false }).allow).toBe(false);
    expect(unlock({}, { ...owner, remote: true, role: 'admin' }).allow).toBe(false);
  });
  it('Local Only households reject every remote command', () => {
    const s = new SafetyEngine(() => t);
    expect(s.evaluate(req({ origin: 'remote' }), dev('sim:light.kamar'), { ...owner, remote: true }, { ...limits, remoteEnabled: false }).allow).toBe(false);
  });
  it('protects the AC compressor from rapid power cycling', () => {
    const s = new SafetyEngine(() => t);
    const on = req({ deviceId: 'sim:climate.kamar', action: 'power_on' });
    s.commit(on, dev('sim:climate.kamar')!);
    t += 30_000;
    expect(s.evaluate(req({ deviceId: 'sim:climate.kamar', action: 'power_off', issuedAt: t }), dev('sim:climate.kamar'), owner, limits)).toMatchObject({ allow: false, reason: expect.stringMatching(/kompresor/) });
    t += COMPRESSOR_MIN_MS;
    expect(s.evaluate(req({ deviceId: 'sim:climate.kamar', action: 'power_off', issuedAt: t }), dev('sim:climate.kamar'), owner, limits).allow).toBe(true);
  });
});

describe('execution lifecycle against the labelled simulator', () => {
  const run = async (text: string, confirm = async () => true) => {
    const sim = new SimulatorAdapter();
    const registry = await sim.list();
    const ex = new HomeExecutor(sim, new SafetyEngine(), Date.now, async () => {});
    const intent = parseHomeCommand(text, registry, scenes);
    const plan = intent?.kind === 'actions' ? intent.actions : intent?.kind === 'scene' ? scenes.find((s) => s.id === intent.sceneId)!.steps : [];
    return { sim, registry, out: await ex.run(plan, registry, owner, limits, intent?.kind === 'scene' ? 'scene' : 'chat', confirm) };
  };
  it('reports state read back from the adapter, not the request', async () => {
    const { out, sim } = await run('Atur AC kamar ke 24 derajat');
    expect(out[0]).toMatchObject({ status: 'reported', state: { temperature: 24 } });
    expect((await sim.read('sim:climate.kamar'))!.state.temperature).toBe(24);
  });
  it('runs a scene step by step and reports partial failure honestly', async () => {
    const { out, registry } = await run('aktifin mode nonton film');
    expect(out.map((o) => o.status)).toEqual(['reported', 'reported', 'reported', 'rejected']);
    const text = describeOutcomes(out, registry, true);
    expect(text).toMatch(/^\[SIMULASI/);
    expect(text).toMatch(/Gorden Ruang Tengah: ✗ tidak dijalankan/);
  });
  it('never unlocks without the re-authentication that does not exist yet', async () => {
    const { out, sim } = await run('buka kunci pintu depan');
    // "buka" is not an unlock verb for the parser; nothing runs and the door stays locked.
    expect(out.every((o) => o.action !== 'unlock' || o.status === 'rejected')).toBe(true);
    expect((await sim.read('sim:lock.depan'))!.state.locked).toBe(true);
  });
});
