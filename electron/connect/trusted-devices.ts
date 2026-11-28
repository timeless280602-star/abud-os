/**
 * ABUD Connect — trusted device pairing and request authentication.
 *
 * Standard primitives only (no custom crypto): ECDSA P-256 / SHA-256 signatures (WebCrypto on the
 * phone, node:crypto on the host), HMAC-SHA256 for the pairing proof, CSPRNG challenges.
 *
 * Pairing: host shows a short-lived single-use challenge (QR or 8-digit code + secret). The device
 * generates a non-extractable key pair, proves knowledge of the challenge secret over its public
 * key, the owner approves on the host, and the device is registered with least-privilege
 * permissions. The challenge is invalidated whatever the outcome.
 *
 * Requests: each request is signed over method, path, timestamp, nonce and body hash. The host
 * stores only public keys, so a stolen host database cannot impersonate a device. Replays are
 * rejected by a nonce cache and a ±60 s clock window. Revoked or suspended devices are refused.
 */
import { createHash, createHmac, createPublicKey, randomBytes, randomInt, timingSafeEqual, verify } from 'node:crypto';

export type Permission = 'chat' | 'voice' | 'home:read' | 'home:low' | 'home:moderate' | 'home:high' | 'computer:tasks' | 'computer:control' | 'files' | 'memory';
export const DEFAULT_PERMISSIONS: Permission[] = ['chat', 'voice', 'home:read', 'home:low'];
export type TrustStatus = 'active' | 'suspended' | 'revoked';

export interface TrustedDevice {
  id: string;
  name: string;
  platform: string;
  category: 'phone' | 'tablet' | 'desktop' | 'browser' | 'tv' | 'other';
  publicKey: string; // SPKI DER, base64
  permissions: Permission[];
  status: TrustStatus;
  pairedAt: number;
  lastSeenAt?: number;
  lastMethod?: 'lan' | 'remote';
  location?: string;
}

export interface Challenge { id: string; code: string; secret: string; expiresAt: number }
interface ChallengeState extends Challenge { attempts: number; used: boolean }

export interface PairRequest {
  challengeId: string;
  code?: string; // when typed instead of scanned
  name: string;
  platform: string;
  category: TrustedDevice['category'];
  publicKey: string;
  proof: string; // base64url HMAC-SHA256(secret, publicKey + "\n" + name)
}

export interface SignedRequest { deviceId: string; method: string; path: string; timestamp: number; nonce: string; bodySha256: string; signature: string }

const CHALLENGE_TTL = 120_000;
const MAX_ATTEMPTS = 5;
const CLOCK_SKEW = 60_000;
const b64url = (b: Buffer) => b.toString('base64url');
const eq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export function pairingProof(secret: string, publicKey: string, name: string) {
  return b64url(createHmac('sha256', Buffer.from(secret, 'base64url')).update(publicKey + '\n' + name).digest());
}
export function canonical(r: Omit<SignedRequest, 'signature'>) {
  return [r.deviceId, r.method.toUpperCase(), r.path, String(r.timestamp), r.nonce, r.bodySha256].join('\n');
}
export const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

export class TrustedDeviceRegistry {
  private challenges = new Map<string, ChallengeState>();
  private nonces = new Map<string, number>();
  private failures: number[] = [];
  constructor(
    private devices: TrustedDevice[] = [],
    private persist: (devices: TrustedDevice[]) => void = () => {},
    private now: () => number = Date.now,
  ) {}

  list(): TrustedDevice[] { return this.devices.map((d) => ({ ...d, permissions: [...d.permissions] })); }

  /** One active challenge at a time; creating a new one invalidates the previous. */
  createChallenge(): Challenge {
    this.challenges.clear();
    const c: ChallengeState = { id: b64url(randomBytes(12)), code: String(randomInt(0, 1e8)).padStart(8, '0'), secret: b64url(randomBytes(32)), expiresAt: this.now() + CHALLENGE_TTL, attempts: 0, used: false };
    this.challenges.set(c.id, c);
    return { id: c.id, code: c.code, secret: c.secret, expiresAt: c.expiresAt };
  }
  cancelChallenge() { this.challenges.clear(); }

  /** Global brake against brute force: at most 10 failed pairing/auth attempts per minute. */
  private throttled() { const t = this.now(); this.failures = this.failures.filter((x) => t - x < 60_000); return this.failures.length >= 10; }
  private fail(msg: string): never { this.failures.push(this.now()); throw Error(msg); }

  /**
   * Validate a pairing request, ask the owner, and register the device.
   * The challenge is consumed on approval, rejection, expiry or too many attempts.
   */
  async pair(req: PairRequest, approve: (d: Pick<TrustedDevice, 'name' | 'platform' | 'category'>, fingerprint: string) => Promise<boolean>): Promise<TrustedDevice> {
    if (this.throttled()) throw Error('Terlalu banyak percobaan. Tunggu satu menit.');
    const c = this.challenges.get(req.challengeId);
    if (!c || c.used) this.fail('Kode pairing tidak valid atau sudah dipakai. Buat kode baru di PC.');
    if (this.now() > c.expiresAt) { this.challenges.delete(c.id); this.fail('Kode pairing kedaluwarsa. Buat kode baru di PC.'); }
    if (++c.attempts > MAX_ATTEMPTS) { this.challenges.delete(c.id); this.fail('Terlalu banyak percobaan untuk kode ini. Buat kode baru.'); }
    const name = String(req.name ?? '').trim().slice(0, 60);
    if (!name || !/^[\p{L}\p{N} ._'()-]+$/u.test(name)) this.fail('Nama perangkat tidak valid.');
    if (req.code !== undefined && !eq(req.code, c.code)) this.fail('Kode pairing salah.');
    let key;
    try { key = createPublicKey({ key: Buffer.from(req.publicKey, 'base64'), format: 'der', type: 'spki' }); } catch { this.fail('Kunci perangkat tidak valid.'); }
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') this.fail('Perangkat harus memakai kunci ECDSA P-256.');
    if (!eq(req.proof, pairingProof(c.secret, req.publicKey, name))) this.fail('Bukti pairing tidak cocok.');
    if (this.devices.some((d) => d.publicKey === req.publicKey && d.status !== 'revoked')) { c.used = true; this.fail('Perangkat ini sudah terdaftar.'); }
    const fingerprint = sha256(Buffer.from(req.publicKey, 'base64')).slice(0, 16).replace(/(.{4})(?=.)/g, '$1-');
    c.used = true; // single use, even if the owner rejects
    const category = (['phone', 'tablet', 'desktop', 'browser', 'tv', 'other'] as const).includes(req.category) ? req.category : 'other';
    const platform = String(req.platform ?? '').slice(0, 40);
    const ok = await approve({ name, platform, category }, fingerprint);
    this.challenges.delete(c.id);
    if (!ok) throw Error('Pairing ditolak di PC.');
    const device: TrustedDevice = { id: b64url(randomBytes(12)), name, platform, category, publicKey: req.publicKey, permissions: [...DEFAULT_PERMISSIONS], status: 'active', pairedAt: this.now() };
    this.devices.push(device);
    this.persist(this.list());
    return { ...device };
  }

  /** Verify a signed request. Returns the device on success; throws otherwise. */
  authenticate(r: SignedRequest, body: string | Uint8Array, method: 'lan' | 'remote'): TrustedDevice {
    if (this.throttled()) throw Error('Terlalu banyak permintaan gagal. Tunggu sebentar.');
    const d = this.devices.find((x) => x.id === r.deviceId);
    if (!d) this.fail('Perangkat tidak dikenal.');
    if (d.status !== 'active') this.fail(d.status === 'revoked' ? 'Akses perangkat ini sudah dicabut.' : 'Perangkat ini sedang ditangguhkan.');
    const t = this.now();
    if (!Number.isFinite(r.timestamp) || Math.abs(t - r.timestamp) > CLOCK_SKEW) this.fail('Jam perangkat tidak sinkron atau permintaan kedaluwarsa.');
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(r.nonce)) this.fail('Nonce tidak valid.');
    for (const [n, at] of this.nonces) if (t - at > 2 * CLOCK_SKEW) this.nonces.delete(n);
    const nonceKey = d.id + ':' + r.nonce;
    if (this.nonces.has(nonceKey)) this.fail('Permintaan ulang (replay) ditolak.');
    if (!eq(r.bodySha256, sha256(body))) this.fail('Isi permintaan tidak cocok dengan tanda tangan.');
    const key = createPublicKey({ key: Buffer.from(d.publicKey, 'base64'), format: 'der', type: 'spki' });
    // WebCrypto produces IEEE P1363 (r||s) signatures.
    const ok = verify('sha256', Buffer.from(canonical(r)), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(r.signature, 'base64url'));
    if (!ok) this.fail('Tanda tangan perangkat tidak valid.');
    this.nonces.set(nonceKey, t);
    d.lastSeenAt = t; d.lastMethod = method;
    return { ...d, permissions: [...d.permissions] };
  }

  private update(id: string, fn: (d: TrustedDevice) => void) {
    const d = this.devices.find((x) => x.id === id);
    if (!d) throw Error('Perangkat tidak ditemukan.');
    fn(d); this.persist(this.list());
    return { ...d };
  }
  rename(id: string, name: string) { const n = name.trim().slice(0, 60); if (!n) throw Error('Nama kosong.'); return this.update(id, (d) => { d.name = n; }); }
  suspend(id: string) { return this.update(id, (d) => { if (d.status === 'active') d.status = 'suspended'; }); }
  resume(id: string) { return this.update(id, (d) => { if (d.status === 'suspended') d.status = 'active'; }); }
  revoke(id: string) { return this.update(id, (d) => { d.status = 'revoked'; d.permissions = []; }); }
  remove(id: string) { const before = this.devices.length; this.devices = this.devices.filter((d) => d.id !== id); if (this.devices.length === before) throw Error('Perangkat tidak ditemukan.'); this.persist(this.list()); }
  setPermissions(id: string, perms: Permission[]) {
    const valid = new Set<Permission>(['chat', 'voice', 'home:read', 'home:low', 'home:moderate', 'home:high', 'computer:tasks', 'computer:control', 'files', 'memory']);
    return this.update(id, (d) => { if (d.status === 'revoked') throw Error('Perangkat sudah dicabut; pasangkan ulang.'); d.permissions = [...new Set(perms.filter((p) => valid.has(p)))]; });
  }
  can(device: TrustedDevice, p: Permission) { return device.status === 'active' && device.permissions.includes(p); }
}
