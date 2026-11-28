import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DemoRecorder, demoCommand } from '../shared/home/demonstration';
import { sampleHome } from '../shared/home/simulator';
import { HomeService } from '../electron/home/service';

const vault = { available: () => true, encrypt: (s: string) => Buffer.from(s), decrypt: (b: Buffer) => b.toString() };
const service = () => { const h = new HomeService(join(mkdtempSync(join(tmpdir(), 'abud-demo-')), 'home.bin'), vault); h.setSimulator(true); return h; };

describe('learn by demonstration (F09)', () => {
  it('recognises start, save, cancel and status', () => {
    expect(demoCommand('mulai rekam')).toEqual({ kind: 'start' });
    expect(demoCommand('Bud, rekam kebiasaan saya')).toEqual({ kind: 'start' });
    expect(demoCommand('simpan sebagai pulang kerja')).toEqual({ kind: 'save', name: 'pulang kerja' });
    expect(demoCommand('batal rekam')).toEqual({ kind: 'cancel' });
    expect(demoCommand('matikan lampu teras')).toBeUndefined();
  });
  it('keeps the last setting per device and never records high-risk actions', () => {
    const r = new DemoRecorder(), devices = sampleHome();
    r.start();
    r.record([{ deviceId: 'sim:light.teras', action: 'power_on' }], devices);
    r.record([{ deviceId: 'sim:light.teras', action: 'power_off' }], devices);
    expect(r.record([{ deviceId: 'sim:lock.depan', action: 'unlock' }], devices)).toEqual(['Kunci Pintu Depan']);
    const scene = r.finish('pulang kerja', [])!;
    expect(scene.steps).toEqual([{ deviceId: 'sim:light.teras', action: 'power_off' }]);
    expect(scene.name).toBe('Mode pulang kerja');
    expect(() => { r.start(); r.record([{ deviceId: 'sim:light.teras', action: 'power_on' }], devices); r.finish('Mode Tidur', [{ name: 'Mode Tidur', aliases: [] }]); }).toThrow(/sudah dipakai/);
  });
  it('owner demonstrates at the PC, saves a scene, and it runs by name with confirmation', async () => {
    const h = service(), confirms: string[] = [];
    const ok = async (p: { title: string }) => { confirms.push(p.title); return true; };
    expect(await h.handle('mulai rekam', 'chat', HomeService.OWNER, ok)).toMatch(/Mulai merekam/);
    expect(await h.handle('matikan lampu teras', 'chat', HomeService.OWNER, ok)).toMatch(/Direkam: 1 langkah/);
    expect(await h.handle('nyalakan tv ruang tengah', 'chat', HomeService.OWNER, ok)).toMatch(/Direkam: 2 langkah/);
    const saved = await h.handle('simpan sebagai pulang kerja', 'chat', HomeService.OWNER, ok);
    expect(saved).toMatch(/Scene disimpan: Mode pulang kerja \(2 langkah\)/);
    expect(confirms.at(-1)).toBe('Simpan scene: Mode pulang kerja');
    // Change the state, then run the taught scene by name.
    await h.handle('nyalakan lampu teras', 'chat', HomeService.OWNER, ok);
    const run = await h.handle('jalankan mode pulang kerja', 'chat', HomeService.OWNER, ok);
    expect(confirms.at(-1)).toBe('Mode pulang kerja');
    expect(run).toMatch(/Mode pulang kerja:/);
    const st = await h.status();
    expect(st.devices.find((d) => d.id === 'sim:light.teras')?.state.on).toBe(false);
    expect(st.scenes.some((s) => s.name === 'Mode pulang kerja')).toBe(true);
    // Persisted across a restart of the service (same file).
  });
  it('a phone or non-owner cannot record, and declined saves keep nothing', async () => {
    const h = service();
    const phone = { read: true, principal: { id: 'dev1', role: 'member' as const, remote: false } };
    expect(await h.handle('mulai rekam', 'chat', phone as never, async () => true)).toMatch(/hanya bisa direkam oleh pemilik/);
    await h.handle('mulai rekam', 'chat', HomeService.OWNER, async () => true);
    await h.handle('matikan lampu teras', 'chat', HomeService.OWNER, async () => true);
    expect(await h.handle('simpan sebagai malam', 'chat', HomeService.OWNER, async () => false)).toMatch(/tidak disimpan/);
    expect((await h.status()).scenes.some((s) => /malam/i.test(s.name))).toBe(false);
  });
});
