/** Encrypted persistence for the trusted-device list (public keys + metadata; never private keys). */
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { TrustedDevice } from './trusted-devices';

export type Vault = { available: () => boolean; encrypt: (s: string) => Buffer; decrypt: (b: Buffer) => string };

export function loadTrusted(file: string, vault: Vault): TrustedDevice[] {
  if (!existsSync(file) || !vault.available()) return [];
  try {
    const raw = JSON.parse(vault.decrypt(readFileSync(file))) as { version: number; devices: TrustedDevice[] };
    if (raw?.version !== 1 || !Array.isArray(raw.devices)) return [];
    return raw.devices.filter((d) => typeof d?.id === 'string' && typeof d.publicKey === 'string' && Array.isArray(d.permissions));
  } catch { return []; }
}
export function saveTrusted(file: string, vault: Vault, devices: TrustedDevice[]) {
  if (!vault.available()) throw Error('Enkripsi OS tidak tersedia; daftar perangkat tidak disimpan.');
  const tmp = file + '.' + randomUUID() + '.tmp';
  try { writeFileSync(tmp, vault.encrypt(JSON.stringify({ version: 1, devices })), { mode: 0o600, flag: 'wx' }); renameSync(tmp, file); } finally { rmSync(tmp, { force: true }); }
}
