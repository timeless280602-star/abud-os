/**
 * Owner PIN for re-authenticating high-risk household actions (unlocking a door).
 * Standard primitives only: scrypt key derivation with a random salt, constant-time comparison.
 * The record is stored encrypted by the OS vault; the PIN itself is never stored or logged.
 * Five wrong PINs lock verification for five minutes.
 */
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

export type Vault = { available: () => boolean; encrypt: (s: string) => Buffer; decrypt: (b: Buffer) => string };
interface PinRecord { v: 1; salt: string; hash: string; failures: number; lockedUntil: number }

const PARAMS = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const MAX_FAILURES = 5, LOCK_MS = 5 * 60_000;
const derive = (pin: string, salt: Buffer) => scryptSync(pin.normalize('NFKC'), salt, 32, PARAMS);
export const validPin = (pin: string) => /^\d{6,12}$/.test(pin);

export class OwnerPin {
  constructor(private file: string, private vault: Vault, private now: () => number = Date.now) {}

  private read(): PinRecord | undefined {
    if (!existsSync(this.file) || !this.vault.available()) return undefined;
    try { const r = JSON.parse(this.vault.decrypt(readFileSync(this.file))) as PinRecord; return r?.v === 1 ? r : undefined; } catch { return undefined; }
  }
  private write(r: PinRecord) {
    if (!this.vault.available()) throw Error('Enkripsi OS tidak tersedia; PIN tidak bisa disimpan dengan aman.');
    const tmp = this.file + '.' + randomUUID() + '.tmp';
    try { writeFileSync(tmp, this.vault.encrypt(JSON.stringify(r)), { mode: 0o600, flag: 'wx' }); renameSync(tmp, this.file); } finally { rmSync(tmp, { force: true }); }
  }
  get configured() { return !!this.read(); }

  /** Sets or changes the PIN. Changing requires the current PIN. */
  set(pin: string, current?: string) {
    if (!validPin(pin)) throw Error('PIN harus 6–12 angka.');
    if (/^(\d)\1+$/.test(pin) || '0123456789012'.includes(pin) || '9876543210987'.includes(pin)) throw Error('PIN terlalu mudah ditebak. Hindari angka berulang atau berurutan.');
    if (this.read() && !this.verify(current ?? '')) throw Error('PIN lama salah.');
    const salt = randomBytes(16);
    this.write({ v: 1, salt: salt.toString('base64'), hash: derive(pin, salt).toString('base64'), failures: 0, lockedUntil: 0 });
  }

  /** True only for the correct PIN while not locked out. Counts failures across restarts. */
  verify(pin: string): boolean {
    const r = this.read();
    if (!r) return false;
    if (this.now() < r.lockedUntil) throw Error(`PIN dikunci karena terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((r.lockedUntil - this.now()) / 60_000)} menit.`);
    const ok = validPin(pin) && timingSafeEqual(derive(pin, Buffer.from(r.salt, 'base64')), Buffer.from(r.hash, 'base64'));
    if (ok) { if (r.failures) this.write({ ...r, failures: 0, lockedUntil: 0 }); return true; }
    const failures = r.failures + 1;
    this.write({ ...r, failures: failures >= MAX_FAILURES ? 0 : failures, lockedUntil: failures >= MAX_FAILURES ? this.now() + LOCK_MS : 0 });
    return false;
  }
  clear(current: string) { if (!this.verify(current)) throw Error('PIN salah.'); rmSync(this.file, { force: true }); }
}
