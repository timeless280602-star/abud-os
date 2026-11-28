import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accessForDevice } from '../shared/home/policy';
import { HomeService } from '../electron/home/service';

const vault = { available: () => true, encrypt: (s: string) => Buffer.from(s), decrypt: (b: Buffer) => b.toString() };
function sim(remoteEnabled = false) {
  const h = new HomeService(join(mkdtempSync(join(tmpdir(), 'abud-home-')), 'home.bin'), vault);
  h.setSimulator(true);
  h.setLimits({ remoteEnabled, climate: { min: 18, max: 28 } });
  return h;
}
const yes = async () => true;
const dev = (permissions: string[]) => ({ id: 'd1', permissions });

describe('trusted device → household access', () => {
  it('maps permissions to roles and keeps LAN local, VPN remote', () => {
    expect(accessForDevice(dev(['chat']), false)).toEqual({ read: false, principal: undefined });
    expect(accessForDevice(dev(['home:read']), false)).toEqual({ read: true, principal: undefined });
    expect(accessForDevice(dev(['home:read', 'home:low']), false).principal).toEqual({ id: 'device:d1', role: 'restricted', remote: false });
    expect(accessForDevice(dev(['home:moderate']), true).principal).toMatchObject({ role: 'member', remote: true });
    expect(accessForDevice(dev(['home:high']), false).principal?.role).toBe('admin');
  });
  it('a device without home permission cannot read or act', async () => {
    const out = await sim().handle('nyalain lampu kamar', 'chat', accessForDevice(dev(['chat']), false), yes);
    expect(out).toMatch(/tidak punya izin ABUD Home/);
  });
  it('read-only devices can query but not act', async () => {
    const h = sim(), a = accessForDevice(dev(['home:read']), false);
    expect(await h.handle('cek perangkat rumah yang masih nyala', 'chat', a, yes)).toMatch(/Masih menyala|Tidak ada perangkat yang menyala/);
    expect(await h.handle('nyalain lampu kamar', 'chat', a, yes)).toMatch(/hanya boleh melihat status/);
  });
  it('low-risk devices switch lights but not the AC', async () => {
    const h = sim(), a = accessForDevice(dev(['home:read', 'home:low']), false);
    expect(await h.handle('nyalain lampu kamar', 'chat', a, yes)).toMatch(/Lampu Kamar/);
    expect(await h.handle('nyalain AC kamar', 'chat', a, yes)).toMatch(/Peran kamu tidak diizinkan/);
  });
  it('Local Only households reject the same device over the VPN, allow it on the LAN', async () => {
    const h = sim(false), lan = accessForDevice(dev(['home:read', 'home:moderate']), false), vpn = accessForDevice(dev(['home:read', 'home:moderate']), true);
    expect(await h.handle('nyalain AC kamar', 'chat', vpn, yes)).toMatch(/Local Only/);
    expect(await h.handle('nyalain AC kamar', 'chat', lan, yes)).not.toMatch(/Local Only|tidak diizinkan/);
  });
  it('the desktop owner keeps full access', async () => {
    expect(await sim().handle('nyalain AC kamar', 'chat', HomeService.OWNER, yes)).not.toMatch(/izin|tidak diizinkan/);
  });
});

describe('household memory and rules', () => {
  it('aliases taught on the dashboard resolve in chat', async () => {
    const h = sim();
    expect(await h.handle('nyalain lampu baca', 'chat', HomeService.OWNER, yes)).toMatch(/Yang mana/);
    h.setAliases('sim:light.kamar', ['Lampu   Baca', '<x>', 'lampu baca']);
    expect((await h.status()).aliases['sim:light.kamar']).toEqual(['lampu baca']);
    expect(await h.handle('nyalain lampu baca', 'chat', HomeService.OWNER, yes)).toMatch(/Lampu Kamar/);
    h.setAliases('sim:light.kamar', []);
    expect((await h.status()).aliases['sim:light.kamar']).toBeUndefined();
  });
  it('rejects nonsensical limits and keeps the excluded list', () => {
    const h = sim();
    h.setLimits({ remoteEnabled: false, excluded: ['sim:lock.depan'] });
    expect(() => h.setLimits({ remoteEnabled: true, climate: { min: 30, max: 20 } })).toThrow(/Rentang suhu/);
    expect(() => h.setLimits({ remoteEnabled: true, maxVolume: 150 })).toThrow(/Volume/);
    h.setLimits({ remoteEnabled: true, climate: { min: 20, max: 26 } });
    return h.status().then((s) => expect(s.limits).toMatchObject({ remoteEnabled: true, climate: { min: 20, max: 26 }, excluded: ['sim:lock.depan'] }));
  });
});
