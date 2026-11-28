import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, randomBytes, sign, webcrypto } from 'node:crypto';
import { TrustedDeviceRegistry, pairingProof, canonical, sha256, type SignedRequest, type TrustedDevice } from '../electron/connect/trusted-devices';

function phone(curve = 'prime256v1') {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: curve });
  const pub = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  const signReq = (r: Omit<SignedRequest, 'signature'>): SignedRequest => ({ ...r, signature: sign('sha256', Buffer.from(canonical(r)), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url') });
  return { pub, signReq };
}
const nonce = () => randomBytes(16).toString('base64url');

function setup() {
  let t = 1_700_000_000_000;
  const saved: TrustedDevice[][] = [];
  const reg = new TrustedDeviceRegistry([], (d) => saved.push(d), () => t);
  return { reg, saved, tick: (ms: number) => { t += ms; }, now: () => t };
}
async function pairOne(reg: TrustedDeviceRegistry, p = phone(), approve: (d: unknown, fingerprint: string) => Promise<boolean> = async () => true) {
  const c = reg.createChallenge();
  const dev = await reg.pair({ challengeId: c.id, name: 'HP Bara', platform: 'Android', category: 'phone', publicKey: p.pub, proof: pairingProof(c.secret, p.pub, 'HP Bara') }, approve);
  return { dev, p, c };
}

describe('trusted device pairing', () => {
  it('pairs with a valid proof, owner approval and least-privilege defaults', async () => {
    const { reg, saved } = setup();
    let fp = '';
    const { dev } = await pairOne(reg, phone(), async (_d, f) => { fp = f; return true; });
    expect(dev).toMatchObject({ name: 'HP Bara', status: 'active', permissions: ['chat', 'voice', 'home:read', 'home:low'] });
    expect(fp).toMatch(/^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/);
    expect(saved.at(-1)).toHaveLength(1);
    expect(JSON.stringify(saved)).not.toMatch(/secret|private/i);
  });
  it('challenge is single use, even when the owner rejects', async () => {
    const { reg } = setup();
    const p = phone(), c = reg.createChallenge();
    const req = { challengeId: c.id, name: 'HP', platform: 'iOS', category: 'phone' as const, publicKey: p.pub, proof: pairingProof(c.secret, p.pub, 'HP') };
    await expect(reg.pair(req, async () => false)).rejects.toThrow(/ditolak/);
    await expect(reg.pair(req, async () => true)).rejects.toThrow(/tidak valid atau sudah dipakai/);
    expect(reg.list()).toHaveLength(0);
  });
  it('rejects expired challenges, wrong proof, wrong code, wrong curve and bad names', async () => {
    const { reg, tick } = setup();
    const p = phone();
    let c = reg.createChallenge();
    const base = (o = {}) => ({ challengeId: c.id, name: 'HP', platform: 'x', category: 'phone' as const, publicKey: p.pub, proof: pairingProof(c.secret, p.pub, 'HP'), ...o });
    await expect(reg.pair(base({ proof: pairingProof(c.secret, p.pub, 'Lain') }), async () => true)).rejects.toThrow(/Bukti pairing/);
    await expect(reg.pair(base({ code: '00000000' === c.code ? '11111111' : '00000000' }), async () => true)).rejects.toThrow(/Kode pairing salah/);
    await expect(reg.pair(base({ name: '<script>' }), async () => true)).rejects.toThrow(/Nama perangkat/);
    const k1 = phone('secp256k1');
    await expect(reg.pair(base({ publicKey: k1.pub, proof: pairingProof(c.secret, k1.pub, 'HP') }), async () => true)).rejects.toThrow(/P-256/);
    c = reg.createChallenge(); tick(121_000);
    await expect(reg.pair(base(), async () => true)).rejects.toThrow(/kedaluwarsa/);
  });
  it('a new challenge invalidates the previous one and attempts are capped', async () => {
    const { reg } = setup();
    const p = phone(), old = reg.createChallenge();
    reg.createChallenge();
    await expect(reg.pair({ challengeId: old.id, name: 'HP', platform: 'x', category: 'phone', publicKey: p.pub, proof: pairingProof(old.secret, p.pub, 'HP') }, async () => true)).rejects.toThrow(/tidak valid/);
    const c = reg.createChallenge();
    const bad = { challengeId: c.id, name: 'HP', platform: 'x', category: 'phone' as const, publicKey: p.pub, proof: 'x' };
    for (let i = 0; i < 5; i++) await expect(reg.pair(bad, async () => true)).rejects.toThrow(/Bukti/);
    await expect(reg.pair(bad, async () => true)).rejects.toThrow(/Terlalu banyak percobaan untuk kode ini/);
  });
  it('global brake after 10 failures per minute', async () => {
    const { reg, tick } = setup();
    for (let i = 0; i < 10; i++) await expect(reg.pair({ challengeId: 'nope', name: 'HP', platform: 'x', category: 'phone', publicKey: '', proof: '' }, async () => true)).rejects.toThrow();
    await expect(reg.pair({ challengeId: 'nope', name: 'HP', platform: 'x', category: 'phone', publicKey: '', proof: '' }, async () => true)).rejects.toThrow(/Tunggu satu menit/);
    tick(61_000);
    await expect(reg.pair({ challengeId: 'nope', name: 'HP', platform: 'x', category: 'phone', publicKey: '', proof: '' }, async () => true)).rejects.toThrow(/tidak valid/);
  });
  it('refuses to pair the same active key twice', async () => {
    const { reg } = setup();
    const { p } = await pairOne(reg);
    await expect(pairOne(reg, p)).rejects.toThrow(/sudah terdaftar/);
  });
});

describe('signed request authentication', () => {
  const body = '{"text":"halo"}';
  it('accepts a valid signature and records last seen', async () => {
    const { reg, now } = setup();
    const { dev, p } = await pairOne(reg);
    const r = p.signReq({ deviceId: dev.id, method: 'post', path: '/chat', timestamp: now(), nonce: nonce(), bodySha256: sha256(body) });
    expect(reg.authenticate(r, body, 'lan')).toMatchObject({ id: dev.id, lastMethod: 'lan' });
  });
  it('rejects replay, tampered body, tampered path, skewed clock, foreign key', async () => {
    const { reg, now } = setup();
    const { dev, p } = await pairOne(reg);
    const r = p.signReq({ deviceId: dev.id, method: 'POST', path: '/chat', timestamp: now(), nonce: nonce(), bodySha256: sha256(body) });
    reg.authenticate(r, body, 'lan');
    expect(() => reg.authenticate(r, body, 'lan')).toThrow(/replay/);
    const r2 = p.signReq({ deviceId: dev.id, method: 'POST', path: '/chat', timestamp: now(), nonce: nonce(), bodySha256: sha256(body) });
    expect(() => reg.authenticate(r2, '{"text":"buka pintu"}', 'lan')).toThrow(/Isi permintaan/);
    expect(() => reg.authenticate({ ...r2, path: '/home/act' }, body, 'lan')).toThrow(/Tanda tangan/);
    const old = p.signReq({ deviceId: dev.id, method: 'POST', path: '/chat', timestamp: now() - 61_000, nonce: nonce(), bodySha256: sha256(body) });
    expect(() => reg.authenticate(old, body, 'lan')).toThrow(/Jam perangkat/);
    const other = phone().signReq({ deviceId: dev.id, method: 'POST', path: '/chat', timestamp: now(), nonce: nonce(), bodySha256: sha256(body) });
    expect(() => reg.authenticate(other, body, 'lan')).toThrow(/Tanda tangan/);
  });
  it('verifies a real WebCrypto ECDSA P-256 signature (same API as the phone browser)', async () => {
    const { reg, now } = setup();
    const kp = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    const pub = Buffer.from(await webcrypto.subtle.exportKey('spki', kp.publicKey)).toString('base64');
    const c = reg.createChallenge();
    const dev = await reg.pair({ challengeId: c.id, name: 'Browser', platform: 'web', category: 'browser', publicKey: pub, proof: pairingProof(c.secret, pub, 'Browser') }, async () => true);
    const r = { deviceId: dev.id, method: 'POST', path: '/chat', timestamp: now(), nonce: nonce(), bodySha256: sha256(body) };
    const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, Buffer.from(canonical(r)))).toString('base64url');
    expect(reg.authenticate({ ...r, signature: sig }, body, 'remote').lastMethod).toBe('remote');
  });
  it('suspended and revoked devices are refused; revoke clears permissions', async () => {
    const { reg, now } = setup();
    const { dev, p } = await pairOne(reg);
    const req = () => p.signReq({ deviceId: dev.id, method: 'POST', path: '/chat', timestamp: now(), nonce: nonce(), bodySha256: sha256(body) });
    reg.suspend(dev.id);
    expect(() => reg.authenticate(req(), body, 'lan')).toThrow(/ditangguhkan/);
    reg.resume(dev.id);
    expect(reg.authenticate(req(), body, 'lan').status).toBe('active');
    reg.revoke(dev.id);
    expect(() => reg.authenticate(req(), body, 'lan')).toThrow(/dicabut/);
    expect(reg.list()[0].permissions).toEqual([]);
    expect(() => reg.setPermissions(dev.id, ['chat'])).toThrow(/pasangkan ulang/);
    reg.resume(dev.id);
    expect(reg.list()[0].status).toBe('revoked');
  });
  it('permissions are filtered to the known set and checked by can()', async () => {
    const { reg } = setup();
    const { dev } = await pairOne(reg);
    const d = reg.setPermissions(dev.id, ['chat', 'home:high', 'root' as never, 'chat']);
    expect(d.permissions).toEqual(['chat', 'home:high']);
    expect(reg.can(d, 'home:high')).toBe(true);
    expect(reg.can(d, 'files')).toBe(false);
  });
  it('list() returns copies that cannot mutate the registry', async () => {
    const { reg } = setup();
    await pairOne(reg);
    const l = reg.list(); l[0].permissions.push('files'); l[0].status = 'revoked';
    expect(reg.list()[0]).toMatchObject({ status: 'active', permissions: ['chat', 'voice', 'home:read', 'home:low'] });
  });
});
