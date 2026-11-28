import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MonitorEngine, parseMonitorRequest, type MonitorRule } from '../shared/monitor';
import { Inbox } from '../electron/inbox';

const folder: MonitorRule = { id: 'f', kind: 'folder', folder: '/d', ext: ['pdf'], label: 'Downloads', enabled: true };
describe('event monitoring (F18)', () => {
  it('first observation is a baseline; later new matching files raise one event', () => {
    const m = new MonitorEngine();
    expect(m.evaluate([folder], { files: { '/d': [{ name: 'lama.pdf', size: 1 }] } })).toEqual([]);
    const ev = m.evaluate([folder], { files: { '/d': [{ name: 'lama.pdf', size: 1 }, { name: 'baru.PDF', size: 2 }, { name: 'foto.png', size: 3 }] } });
    expect(ev).toHaveLength(1);
    expect(ev[0].detail).toBe('baru.PDF');
    expect(m.evaluate([folder], { files: { '/d': [{ name: 'lama.pdf', size: 1 }, { name: 'baru.PDF', size: 2 }] } })).toEqual([]);
    // A missing source is skipped, not read as "everything deleted".
    expect(m.evaluate([folder], {})).toEqual([]);
  });
  it('device rules fire on the transition into the watched state only', () => {
    const r: MonitorRule = { id: 'door', kind: 'device', deviceId: 'ha:lock.depan', field: 'locked', equals: false, label: 'Pintu depan tidak terkunci', enabled: true };
    const snap = (locked: boolean) => ({ devices: [{ id: 'ha:lock.depan', name: 'Kunci depan', available: true, state: { locked } }] });
    const m = new MonitorEngine();
    expect(m.evaluate([r], snap(false))).toEqual([]); // baseline, even if already unlocked
    expect(m.evaluate([r], snap(true))).toEqual([]);
    expect(m.evaluate([r], snap(false))[0]).toMatchObject({ title: 'Pintu depan tidak terkunci', detail: 'Kunci depan: tidak terkunci' });
    expect(m.evaluate([r], snap(false))).toEqual([]);
  });
  it('threshold rules fire once and re-arm only after recovering', () => {
    const r: MonitorRule = { id: 'p', kind: 'power', aboveW: 1000, label: 'Daya tinggi', enabled: true };
    const w = (powerW: number) => ({ devices: [{ id: 'a', name: 'AC', available: true, state: { powerW } }] });
    const m = new MonitorEngine();
    expect(m.evaluate([r], w(500))).toEqual([]);
    expect(m.evaluate([r], w(1200))).toHaveLength(1);
    expect(m.evaluate([r], w(1300))).toEqual([]);
    expect(m.evaluate([r], w(950))).toEqual([]); // still within 10% of the line: not re-armed
    expect(m.evaluate([r], w(1100))).toEqual([]);
    expect(m.evaluate([r], w(800))).toEqual([]);
    expect(m.evaluate([r], w(1100))).toHaveLength(1);
    const ram: MonitorRule = { id: 'r', kind: 'ram', belowGiB: 2, label: 'RAM rendah', enabled: true };
    expect(m.evaluate([ram], { freeRamGiB: 4 })).toEqual([]);
    expect(m.evaluate([ram], { freeRamGiB: 1.5 })[0].detail).toMatch(/1\.5 GiB/);
  });
  it('reports newly failed tasks and ignores disabled rules', () => {
    const r: MonitorRule = { id: 't', kind: 'task_failed', label: 'x', enabled: true };
    const m = new MonitorEngine();
    m.evaluate([r], { tasks: [{ id: '1', title: 'Backup', status: 'failed' }] });
    expect(m.evaluate([r], { tasks: [{ id: '1', title: 'Backup', status: 'failed' }, { id: '2', title: 'Laporan', status: 'failed', error: 'file hilang' }] })).toEqual([expect.objectContaining({ title: 'Tugas gagal: Laporan', detail: 'file hilang' })]);
    expect(new MonitorEngine().evaluate([{ ...folder, enabled: false }], { files: { '/d': [] } })).toEqual([]);
  });
  it('understands plain requests', () => {
    expect(parseMonitorRequest('pantau folder Downloads, kabari kalau ada file PDF baru')).toEqual({ kind: 'folder', folderHint: 'Downloads', ext: ['pdf'] });
    expect(parseMonitorRequest('kabari kalau RAM di bawah 2 GB')).toEqual({ kind: 'ram', belowGiB: 2 });
    expect(parseMonitorRequest('beri tahu kalau pemakaian listrik di atas 1,5 kW')).toEqual({ kind: 'power', aboveW: 1500 });
    expect(parseMonitorRequest('kabari kalau ada tugas yang gagal')).toEqual({ kind: 'task_failed' });
    expect(parseMonitorRequest('kabari kalau pintu depan tidak terkunci')).toMatchObject({ kind: 'device', deviceHint: 'pintu depan', field: 'locked', equals: false });
    expect(parseMonitorRequest('nyalakan lampu teras')).toBeUndefined();
  });
});

describe('universal inbox (F15)', () => {
  it('stores, dedupes by reference, tracks unread, and survives a restart', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'abud-inbox-')), 'inbox.json');
    const a = new Inbox(file);
    a.add('monitor', 'File baru: Downloads', 'baru.pdf');
    a.add('gmail', 'Tagihan listrik', 'PLN', 'msg-1');
    expect(a.add('gmail', 'Tagihan listrik', 'PLN', 'msg-1')).toBeUndefined();
    expect(a.unread()).toBe(2);
    const b = new Inbox(file);
    expect(b.list().map((i) => i.source)).toEqual(['gmail', 'monitor']);
    b.markRead(b.list({ source: 'gmail' })[0].id);
    expect(b.list({ unread: true })).toHaveLength(1);
    b.clearRead();
    expect(new Inbox(file).list()).toHaveLength(1);
  });
});
