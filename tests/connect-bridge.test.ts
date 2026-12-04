import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startOnSharedPort } from './helpers/phone-port';
// The sandbox has no private LAN interface; give the bridge one so it starts. Requests still go to 127.0.0.1.
vi.mock('node:os', async (orig) => ({ ...(await orig<typeof import('node:os')>()), networkInterfaces: () => ({ wlan0: [{ family: 'IPv4', internal: false, address: '192.168.77.10' }] }) }));
import { request } from 'node:https';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, webcrypto } from 'node:crypto';
import { PhoneBridge } from '../electron/phone';
import { TrustedDeviceRegistry, canonical, pairingProof, sha256 } from '../electron/connect/trusted-devices';

// End-to-end over real HTTPS on 127.0.0.1: pair with a WebCrypto key, then make signed calls.
const root = mkdtempSync(join(tmpdir(), 'abud-connect-'));
const reg = new TrustedDeviceRegistry();
const calls: { method: string; device?: string }[] = [];
let approveNext = true;
const bridge = new PhoneBridge(root, root, async (method, _input, device) => { calls.push({ method, device: device?.id }); return method === 'newChat' ? 'chat-1' : 'ok'; }, async () => {}, { registry: reg, approve: async () => approveNext });
let ca = '';

function post(path: string, body: string, headers: Record<string, string> = {}): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const r = request({ host: '127.0.0.1', port: 3210, path, method: 'POST', ca, headers: { Host: '127.0.0.1:3210', Origin: 'https://127.0.0.1:3210', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...headers } }, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve({ status: res.statusCode!, json: JSON.parse(d) }));
    });
    r.on('error', reject); r.end(body);
  });
}
async function signed(id: string, key: webcrypto.CryptoKey, body: string, ts = Date.now()) {
  const r = { deviceId: id, method: 'POST', path: '/api', timestamp: ts, nonce: randomBytes(16).toString('base64url'), bodySha256: sha256(body) };
  const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(canonical(r)))).toString('base64url');
  return { 'X-ABUD-Device': id, 'X-ABUD-Time': String(r.timestamp), 'X-ABUD-Nonce': r.nonce, 'X-ABUD-Body-SHA256': r.bodySha256, 'X-ABUD-Signature': sig };
}

describe('ABUD Connect over the phone bridge (real HTTPS, loopback)', () => {
  let keys: webcrypto.CryptoKeyPair, pub = '', deviceId = '';
  beforeAll(async () => {
    await startOnSharedPort(() => bridge.start());
    ca = JSON.parse(readFileSync(join(root, 'phone-tls.json'), 'utf8')).cert;
    keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    pub = Buffer.from(await webcrypto.subtle.exportKey('spki', keys.publicKey)).toString('base64');
  }, 30_000);
  afterAll(async () => { await bridge.stop(); });

  it('rejects unsigned, unauthenticated API calls', async () => {
    expect((await post('/api', JSON.stringify({ method: 'newChat' }))).status).toBe(403);
  });
  it('owner rejection leaves no device behind', async () => {
    approveNext = false;
    const c = reg.createChallenge();
    const r = await post('/pair', JSON.stringify({ challengeId: c.id, name: 'HP Uji', platform: 'Android', category: 'phone', publicKey: pub, proof: pairingProof(c.secret, pub, 'HP Uji') }));
    expect(r).toMatchObject({ status: 400, json: { error: expect.stringMatching(/ditolak/) } });
    expect(reg.list()).toHaveLength(0);
    approveNext = true;
  });
  it('pairs, then signed requests reach the PC with the device identity', async () => {
    const c = reg.createChallenge();
    const r = await post('/pair', JSON.stringify({ challengeId: c.id, name: 'HP Uji', platform: 'Android', category: 'phone', publicKey: pub, proof: pairingProof(c.secret, pub, 'HP Uji') }));
    expect(r.status).toBe(200);
    deviceId = r.json.value.deviceId;
    const body = JSON.stringify({ method: 'newChat' });
    const ok = await post('/api', body, await signed(deviceId, keys.privateKey, body));
    expect(ok).toMatchObject({ status: 200, json: { value: 'chat-1' } });
    expect(calls.at(-1)).toEqual({ method: 'newChat', device: deviceId });
  });
  it('replayed, tampered and unpermitted requests are refused', async () => {
    const body = JSON.stringify({ method: 'stop' });
    const h = await signed(deviceId, keys.privateKey, body);
    expect((await post('/api', body, h)).status).toBe(200);
    expect((await post('/api', body, h)).json.error).toMatch(/replay/);
    const h2 = await signed(deviceId, keys.privateKey, body);
    expect((await post('/api', JSON.stringify({ method: 'mobileFile' }), h2)).json.error).toMatch(/Isi permintaan/);
    const fileBody = JSON.stringify({ method: 'mobileFile' });
    expect((await post('/api', fileBody, await signed(deviceId, keys.privateKey, fileBody))).json.error).toMatch(/tidak punya izin/);
    const n = calls.length;
    reg.revoke(deviceId);
    expect((await post('/api', body, await signed(deviceId, keys.privateKey, body))).json.error).toMatch(/dicabut/);
    expect(calls.length).toBe(n);
  });
});

describe('Remote Connect routing (overlay VPN)', async () => {
  const { accessRoute, overlayAddress } = await import('../electron/phone');
  const lan = new Set(['192.168.77.10:3210', '127.0.0.1:3210']);
  it('recognises only the RFC 6598 range as overlay', () => {
    expect(overlayAddress('100.64.0.1')).toBe(true);
    expect(overlayAddress('100.127.255.254')).toBe(true);
    expect(overlayAddress('::ffff:100.100.1.2')).toBe(true);
    expect(overlayAddress('100.63.0.1')).toBe(false);
    expect(overlayAddress('100.128.0.1')).toBe(false);
    expect(overlayAddress('8.8.8.8')).toBe(false);
  });
  it('remote route exists only when enabled and only to the PC overlay address', () => {
    expect(accessRoute('100.100.1.2', '100.90.0.5:3210', lan, new Set())).toBeNull();
    const remote = new Set(['100.90.0.5:3210']);
    expect(accessRoute('100.100.1.2', '100.90.0.5:3210', lan, remote)).toBe('remote');
    expect(accessRoute('100.100.1.2', '192.168.77.10:3210', lan, remote)).toBeNull();
    expect(accessRoute('203.0.113.9', '100.90.0.5:3210', lan, remote)).toBeNull();
    expect(accessRoute('192.168.77.20', '192.168.77.10:3210', lan, remote)).toBe('lan');
    expect(accessRoute('192.168.77.20', 'evil.example:3210', lan, remote)).toBeNull();
  });
});
