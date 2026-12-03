// RC26: Wake-on-LAN (XDV-07).
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseMac, magicPacket, wolCommand, WolStore, sendWake, wolList, maskMac, WOL_MAX, WOL_TARGETS } from '../electron/wake-on-lan';

const vault = { available: () => true, encrypt: (s: string) => Buffer.from([...Buffer.from(s)].map((b) => b ^ 0x5a)), decrypt: (b: Buffer) => Buffer.from([...b].map((x) => x ^ 0x5a)).toString() };

describe('Wake-on-LAN', () => {
  it('parses common MAC spellings and refuses broadcast, zero, multicast and junk', () => {
    expect(parseMac('aa:bb:cc:dd:ee:f0')).toBe('AA:BB:CC:DD:EE:F0');
    expect(parseMac('AA-BB-CC-DD-EE-F0')).toBe('AA:BB:CC:DD:EE:F0');
    expect(parseMac('aabb.ccdd.eef0')).toBe('AA:BB:CC:DD:EE:F0');
    expect(parseMac('aabbccddeef0')).toBe('AA:BB:CC:DD:EE:F0');
    for (const bad of ['ff:ff:ff:ff:ff:ff', '00:00:00:00:00:00', '01:00:5e:00:00:01', 'aa:bb:cc:dd:ee', 'aa:bb-cc:dd:ee:ff', 'zz:bb:cc:dd:ee:ff', '192.168.1.10']) expect(parseMac(bad)).toBeNull();
  });
  it('builds the standard 102-byte magic packet', () => {
    const p = magicPacket('AA:BB:CC:DD:EE:F0');
    expect(p.length).toBe(102);
    expect(p.subarray(0, 6).equals(Buffer.alloc(6, 0xff))).toBe(true);
    for (let i = 0; i < 16; i++) expect(p.subarray(6 + i * 6, 12 + i * 6).toString('hex')).toBe('aabbccddeef0');
    expect(() => magicPacket('nope')).toThrow(/MAC/);
  });
  it('reads chat commands; free phrases are not explicit so "nyalakan lampu" can fall through', () => {
    expect(wolCommand('/wol')).toEqual({ kind: 'list' });
    expect(wolCommand('/wol tambah PC kantor AA:BB:CC:DD:EE:F0')).toEqual({ kind: 'add', name: 'PC kantor', mac: 'AA:BB:CC:DD:EE:F0' });
    expect(wolCommand('/wol hapus PC kantor')).toEqual({ kind: 'remove', name: 'PC kantor' });
    expect(wolCommand('/wol PC kantor')).toEqual({ kind: 'wake', name: 'PC kantor', explicit: true });
    expect(wolCommand('tolong nyalakan PC kantor!')).toEqual({ kind: 'wake', name: 'kantor', explicit: false });
    expect(wolCommand('bangunkan server rumah lewat jaringan')).toEqual({ kind: 'wake', name: 'server rumah', explicit: false });
    expect(wolCommand('nyalakan lampu kamar')).toEqual({ kind: 'wake', name: 'lampu kamar', explicit: false });
    expect(wolCommand('apa itu wake on lan?')).toBeUndefined();
  });
  it('stores devices encrypted, finds them with or without "PC", and enforces limits', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'abud-wol-')), 'wol.bin');
    const s = new WolStore(file, vault);
    expect(s.list()).toEqual([]);
    s.add('PC kantor', 'aa-bb-cc-dd-ee-f0', new Date('2026-12-02T10:00:00Z'));
    expect(readFileSync(file).toString()).not.toMatch(/kantor|AA:BB/);
    expect(s.find('kantor')?.mac).toBe('AA:BB:CC:DD:EE:F0');
    expect(s.find('pc kantor')?.name).toBe('PC kantor');
    expect(s.find('lampu kamar')).toBeUndefined();
    s.add('pc KANTOR', '00:11:22:33:44:56');
    expect(s.list()).toHaveLength(1);
    expect(() => s.add('x', 'ff:ff:ff:ff:ff:ff')).toThrow(/MAC/);
    expect(() => s.add('<script>', '00:11:22:33:44:56')).toThrow(/Nama/);
    for (let i = 1; i < WOL_MAX; i++) s.add('pc' + i, '00:11:22:33:44:56');
    expect(() => s.add('one more', '00:11:22:33:44:56')).toThrow(/Maksimal/);
    expect(s.remove('pc1')).toBe(true); expect(s.remove('pc1')).toBe(false);
    expect(new WolStore(file, { ...vault, available: () => false }).list()).toEqual([]);
    expect(() => new WolStore(join(tmpdir(), 'none-' + Date.now()), { ...vault, available: () => false }).add('a', '00:11:22:33:44:56')).toThrow(/terenkripsi/);
    expect(existsSync(file + '.tmp')).toBe(false);
  });
  it('sends only to the local broadcast address on ports 9 and 7, and fails only if both fail', async () => {
    const sent: [number, string, number][] = [];
    expect(await sendWake('AA:BB:CC:DD:EE:F0', { send: async (b, port, addr) => { sent.push([b.length, addr, port]); } })).toBe(2);
    expect(sent).toEqual([[102, '255.255.255.255', 9], [102, '255.255.255.255', 7]]);
    expect(WOL_TARGETS.every((t) => t.address === '255.255.255.255')).toBe(true);
    let n = 0;
    expect(await sendWake('AA:BB:CC:DD:EE:F0', { send: async () => { if (n++ === 0) throw Error('x'); } })).toBe(1);
    await expect(sendWake('AA:BB:CC:DD:EE:F0', { send: async () => { throw Error('x'); } })).rejects.toThrow(/jaringan lokal/);
  });
  it('lists with masked MAC addresses', () => {
    expect(maskMac('AA:BB:CC:DD:EE:F0')).toBe('AA:BB:CC:••:••:••');
    expect(wolList([{ name: 'PC kantor', mac: 'AA:BB:CC:DD:EE:F0', added: '' }])).toMatch(/PC kantor \(AA:BB:CC:••/);
    expect(wolList([])).toMatch(/BIOS/);
  });
  it('main wires it desktop-only, asks before sending, and only takes free phrases for saved devices', () => {
    const m = readFileSync('electron/main.ts', 'utf8');
    const h = m.slice(m.indexOf('async function wolHandle('), m.indexOf('async function ask('));
    expect(h.indexOf('await ask(')).toBeGreaterThan(0);
    expect(h.indexOf('await ask(')).toBeLessThan(h.indexOf('sendWake('));
    expect(m).toMatch(/Wake-on-LAN hanya bisa dipakai dari ABUD desktop/);
    expect(m).toMatch(/wc\.kind!=="wake"\|\|wc\.explicit\|\|wolDev/);
    expect(m).not.toMatch(/child_process[^\n]*wake|wakeonlan|etherwake/i);
  });
});
