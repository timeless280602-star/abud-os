import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dueRoutines, parseRoutine, parseSchedule, type HomeRoutine } from '../shared/home/routines';
import { sampleHome, sampleScenes } from '../shared/home/simulator';
import { HomeService } from '../electron/home/service';

const devices = sampleHome(), scenes = sampleScenes();
const vault = { available: () => true, encrypt: (s: string) => Buffer.from(s), decrypt: (b: Buffer) => b.toString() };

describe('routine understanding', () => {
  it('parses times, parts of day and days', () => {
    expect(parseSchedule('setiap hari jam 18.00 nyalain lampu teras')).toEqual({ trigger: { kind: 'time', at: '18:00', days: [0, 1, 2, 3, 4, 5, 6] }, rest: 'nyalain lampu teras' });
    expect(parseSchedule('hari kerja jam 6 pagi aktifin mode kerja')?.trigger).toEqual({ kind: 'time', at: '06:00', days: [1, 2, 3, 4, 5] });
    expect(parseSchedule('tiap sabtu pukul 9 malam matikan tv')?.trigger).toMatchObject({ at: '21:00', days: [6] });
    expect(parseSchedule('jam 12 siang nyalain ac kamar')?.trigger.at).toBe('12:00');
    expect(parseSchedule('jam 25 nyalain lampu')).toBeUndefined();
  });
  it('turns a scheduled command into a routine grounded in the registry', () => {
    expect(parseRoutine('setiap hari jam 18.00 nyalain lampu teras', devices, scenes)).toMatchObject({ kind: 'routine', steps: [{ deviceId: 'sim:light.teras', action: 'power_on' }] });
    expect(parseRoutine('hari kerja jam 6 pagi aktifin mode kerja', devices, scenes)).toMatchObject({ kind: 'routine', sceneId: 'work' });
    expect(parseRoutine('setiap hari jam 7 nyalain lampu', devices, scenes)?.kind).toBe('clarify');
  });
  it('refuses condition triggers it cannot verify, and ignores non-home text', () => {
    expect(parseRoutine('nyalain lampu teras kalau sudah gelap', devices, scenes)).toMatchObject({ kind: 'unsupported', reason: expect.stringMatching(/kondisi/) });
    expect(parseRoutine('jam 9 meeting sama andi', devices, scenes)).toBeUndefined();
    expect(parseRoutine('ingatkan aku jam 5 sore', devices, scenes)).toBeUndefined();
    expect(parseRoutine('nyalain lampu kamar', devices, scenes)).toBeUndefined();
  });
});

describe('routine scheduling', () => {
  const r = (at: string, days = [0, 1, 2, 3, 4, 5, 6], extra: Partial<HomeRoutine> = {}): HomeRoutine => ({ id: at, name: at, trigger: { kind: 'time', at, days }, steps: [], enabled: true, createdAt: 0, ...extra });
  const at = (h: number, m: number, s = 0) => new Date(2026, 10, 28, h, m, s).getTime(); // Saturday
  it('fires once inside the tick window on matching days only', () => {
    expect(dueRoutines([r('18:00')], at(17, 59, 50), at(18, 0, 5)).due).toHaveLength(1);
    expect(dueRoutines([r('18:00')], at(18, 0, 5), at(18, 0, 20)).due).toHaveLength(0);
    expect(dueRoutines([r('18:00', [1, 2, 3, 4, 5])], at(17, 59, 50), at(18, 0, 5)).due).toHaveLength(0);
    expect(dueRoutines([r('18:00', undefined, { enabled: false })], at(17, 59), at(18, 1)).due).toHaveLength(0);
    expect(dueRoutines([r('18:00', undefined, { lastRunAt: at(18, 0) })], at(17, 59), at(18, 1)).due).toHaveLength(0);
  });
  it('does not catch up after sleep: reports missed instead', () => {
    const out = dueRoutines([r('18:00')], at(17, 0), at(19, 0));
    expect(out.due).toHaveLength(0);
    expect(out.missed).toHaveLength(1);
  });
});

describe('routines end to end on the labelled simulator', () => {
  it('owner creates with preview and confirmation; it runs once when due', async () => {
    const h = new HomeService(join(mkdtempSync(join(tmpdir(), 'abud-rt-')), 'home.bin'), vault);
    h.setSimulator(true);
    let preview = '';
    const msg = await h.handle('setiap hari jam 18.00 nyalain lampu teras', 'chat', HomeService.OWNER, async (p) => { preview = p.detail; return true; });
    expect(msg).toMatch(/Rutinitas disimpan/);
    expect(preview).toMatch(/Lampu Teras: power_on/);
    const [routine] = (await h.status()).routines;
    expect(routine).toMatchObject({ enabled: true, when: 'setiap hari jam 18:00' });
    const t = new Date(); t.setHours(18, 0, 30, 0);
    (h as unknown as { routineTick: number }).routineTick = t.getTime() - 60_000;
    const lines = await h.runDueRoutines(t.getTime());
    expect(lines.join('\n')).toMatch(/Lampu Teras/);
    expect((await h.devices(undefined, 0)).find((d) => d.id === 'sim:light.teras')?.state.on).toBe(true);
    expect(await h.runDueRoutines(t.getTime() + 10_000)).toEqual([]);
  });
  it('cancelled preview saves nothing; phones and devices cannot create routines', async () => {
    const h = new HomeService(join(mkdtempSync(join(tmpdir(), 'abud-rt-')), 'home.bin'), vault);
    h.setSimulator(true);
    expect(await h.handle('setiap hari jam 18.00 nyalain lampu teras', 'chat', HomeService.OWNER, async () => false)).toMatch(/tidak disimpan/);
    expect(await h.handle('setiap hari jam 18.00 nyalain lampu teras', 'chat', { read: true, principal: { id: 'device:x', role: 'member', remote: false } }, async () => true)).toMatch(/hanya bisa dibuat oleh pemilik/);
    expect((await h.status()).routines).toEqual([]);
  });
  it('routines never unlock doors', async () => {
    const h = new HomeService(join(mkdtempSync(join(tmpdir(), 'abud-rt-')), 'home.bin'), vault);
    h.setSimulator(true);
    (h as unknown as { config: { routines: HomeRoutine[] } }).config.routines = [{ id: 'u', name: 'buka pintu', trigger: { kind: 'time', at: '07:00', days: [0, 1, 2, 3, 4, 5, 6] }, steps: [{ deviceId: 'sim:lock.depan', action: 'unlock' }], enabled: true, createdAt: 0 }];
    const t = new Date(); t.setHours(7, 0, 10, 0);
    (h as unknown as { routineTick: number }).routineTick = t.getTime() - 15_000;
    const lines = await h.runDueRoutines(t.getTime());
    expect(lines.join('\n')).toMatch(/✗/);
    expect((await h.devices(undefined, 0)).find((d) => d.id === 'sim:lock.depan')?.state.locked).toBe(true);
  });
});
