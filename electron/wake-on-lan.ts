// RC26 (roadmap XDV-07): Wake-on-LAN. The owner saves a computer by name and MAC address, then says
// "nyalakan PC kantor" and ABUD sends the standard magic packet on the local network.
// - No shell, no external program: one UDP datagram to the limited broadcast address, ports 9 and 7.
// - The device list is stored encrypted with the OS keychain, like the other local vaults.
// - Desktop only, and every wake asks the owner first in the desktop dialog.
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';

export const WOL_MAX = 20;
export type WolDevice = { name: string; mac: string; added: string };
export type WolCommand =
  | { kind: 'list' }
  | { kind: 'add'; name: string; mac: string }
  | { kind: 'remove'; name: string }
  | { kind: 'wake'; name: string; explicit: boolean }
  | { kind: 'help' };

/** "AA:BB:CC:DD:EE:FF", "aa-bb-cc-dd-ee-ff" or "aabb.ccdd.eeff" → "AA:BB:CC:DD:EE:FF". Refuses broadcast, zero and multicast. */
export function parseMac(raw: string): string | null {
  const s = raw.trim();
  if (!/^(?:[0-9a-f]{2}([:-])(?:[0-9a-f]{2}\1){4}[0-9a-f]{2}|[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}|[0-9a-f]{12})$/i.test(s)) return null;
  const hex = s.replace(/[^0-9a-f]/gi, '').toUpperCase();
  if (/^F{12}$/.test(hex) || /^0{12}$/.test(hex) || parseInt(hex.slice(0, 2), 16) & 1) return null;
  return hex.match(/../g)!.join(':');
}

/** 6 × 0xFF followed by the MAC 16 times (102 bytes). */
export function magicPacket(mac: string): Buffer {
  const m = parseMac(mac); if (!m) throw Error('Alamat MAC tidak valid.');
  const b = Buffer.from(m.replace(/:/g, ''), 'hex');
  return Buffer.concat([Buffer.alloc(6, 0xff), ...Array.from({ length: 16 }, () => b)]);
}

const cleanName = (s: string) => s.normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
const key = (s: string) => cleanName(s).toLowerCase();
const NAME = /^[\p{L}\p{N} ._'-]{1,40}$/u;

/** Chat commands. A free phrase ("nyalakan PC kantor") is not explicit: the caller acts on it only when the name is a saved device,
 * so "nyalakan lampu" still reaches the smart-home parser. */
export function wolCommand(text: string): WolCommand | undefined {
  const t = cleanName(text).replace(/[.!?]+$/, '');
  let m: RegExpExecArray | null;
  if (/^\/wol$/i.test(t) || /^(?:daftar|list)\s+(?:wol|wake[- ]on[- ]lan)$/i.test(t)) return { kind: 'list' };
  if (/^\/wol\s+(?:help|bantuan)$/i.test(t)) return { kind: 'help' };
  if ((m = /^\/wol\s+(?:tambah|add|simpan)\s+(.+?)\s+((?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}|[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}|[0-9a-f]{12})$/i.exec(t))) return { kind: 'add', name: m[1], mac: m[2] };
  if ((m = /^\/wol\s+(?:hapus|remove|delete)\s+(.+)$/i.exec(t))) return { kind: 'remove', name: m[1] };
  if ((m = /^\/wol\s+(?:wake\s+|nyalakan\s+)?(.+)$/i.exec(t))) return { kind: 'wake', name: m[1], explicit: true };
  if ((m = /^(?:tolong\s+)?(?:wake[- ]on[- ]lan|bangunkan|nyalakan|hidupkan|wake)\s+(?:komputer\s+|pc\s+|laptop\s+)?(.+?)(?:\s+(?:dari\s+jauh|lewat\s+jaringan|pakai\s+wol))?$/i.exec(t))) return { kind: 'wake', name: m[1], explicit: false };
  return undefined;
}

export type WolVault = { available(): boolean; encrypt(s: string): Buffer; decrypt(b: Buffer): string };

export class WolStore {
  constructor(private file: string, private vault: WolVault) {}
  list(): WolDevice[] {
    if (!existsSync(this.file) || !this.vault.available()) return [];
    try {
      const raw = JSON.parse(this.vault.decrypt(readFileSync(this.file)));
      return Array.isArray(raw) ? raw.filter((d) => d && typeof d.name === 'string' && parseMac(String(d.mac))).slice(0, WOL_MAX) : [];
    } catch { return []; }
  }
  private save(list: WolDevice[]) {
    if (!this.vault.available()) throw Error('Penyimpanan terenkripsi sistem belum tersedia, jadi perangkat tidak disimpan.');
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, this.vault.encrypt(JSON.stringify(list)), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
  find(name: string): WolDevice | undefined {
    const k = key(name).replace(/^(?:komputer|pc|laptop)\s+/, '');
    const list = this.list();
    return list.find((d) => key(d.name) === k) ?? list.find((d) => key(d.name).replace(/^(?:komputer|pc|laptop)\s+/, '') === k);
  }
  add(name: string, mac: string, now = new Date()): WolDevice {
    const n = cleanName(name), m = parseMac(mac);
    if (!NAME.test(n)) throw Error('Nama perangkat 1–40 karakter, huruf, angka, spasi, titik, garis bawah atau tanda hubung.');
    if (!m) throw Error('Alamat MAC tidak valid. Contoh: AA:BB:CC:DD:EE:FF.');
    const list = this.list().filter((d) => key(d.name) !== key(n));
    if (list.length >= WOL_MAX) throw Error(`Maksimal ${WOL_MAX} perangkat Wake-on-LAN.`);
    const d = { name: n, mac: m, added: now.toISOString() };
    this.save([...list, d]);
    return d;
  }
  remove(name: string): boolean {
    const list = this.list(); const next = list.filter((d) => key(d.name) !== key(name));
    if (next.length === list.length) return false;
    this.save(next); return true;
  }
}

export type WolPort = { send(packet: Buffer, port: number, address: string): Promise<void> };
export const WOL_TARGETS = [{ address: '255.255.255.255', port: 9 }, { address: '255.255.255.255', port: 7 }] as const;

export async function sendWake(mac: string, port: WolPort): Promise<number> {
  const p = magicPacket(mac);
  let sent = 0;
  for (const t of WOL_TARGETS) { try { await port.send(p, t.port, t.address); sent++; } catch { /* try the other port */ } }
  if (!sent) throw Error('Paket Wake-on-LAN tidak bisa dikirim. Pastikan komputer ini tersambung ke jaringan lokal.');
  return sent;
}

/** Node UDP sender, created only when a wake is approved. */
export async function udpPort(): Promise<WolPort & { close(): void }> {
  const { createSocket } = await import('node:dgram');
  const s = createSocket('udp4');
  await new Promise<void>((res, rej) => { s.once('error', rej); s.bind(0, () => { s.setBroadcast(true); res(); }); });
  return {
    send: (b, port, address) => new Promise<void>((res, rej) => s.send(b, port, address, (e) => (e ? rej(e) : res()))),
    close: () => { try { s.close(); } catch { /* closed */ } },
  };
}

export const maskMac = (mac: string) => mac.slice(0, 8) + ':••:••:••';

export function wolList(list: WolDevice[]): string {
  if (!list.length) return 'Belum ada perangkat Wake-on-LAN. Tambahkan dengan: /wol tambah <nama> <MAC>, misalnya "/wol tambah PC kantor AA:BB:CC:DD:EE:FF". Wake-on-LAN harus diaktifkan dulu di BIOS/UEFI dan pengaturan kartu jaringan komputer itu.';
  return 'Perangkat Wake-on-LAN:\n' + list.map((d) => `- ${d.name} (${maskMac(d.mac)})`).join('\n') + '\nNyalakan dengan "nyalakan <nama>" atau "/wol <nama>".';
}

export const WOL_HELP = 'Wake-on-LAN: "/wol" (daftar), "/wol tambah <nama> <MAC>", "/wol hapus <nama>", "nyalakan <nama>". Paket dikirim hanya ke jaringan lokal (broadcast), jadi komputer tujuan harus satu jaringan dan Wake-on-LAN-nya aktif di BIOS/UEFI.';
