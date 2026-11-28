import { describe, expect, it } from 'vitest';
import { buildMission, type MissionInput } from '../shared/mission';

const now = Date.UTC(2026, 10, 28, 10);
const base: MissionInput = {
  now, safety: { locked: false }, tasks: [], reminders: [], inbox: { unread: 0, latest: [] }, monitors: { enabled: 0, total: 0 },
  devices: [], usage: { todayCalls: 0, cloudShare: 0 }, system: { freeRamGiB: 8, totalRamGiB: 16, uptimeS: 100, localModel: 'qwen3:4b' },
};
describe('mission control (F16)', () => {
  it('is quiet when nothing needs the owner', () => {
    const v = buildMission(base);
    expect(v.attention).toEqual([]);
    expect(v.home).toBeUndefined();
  });
  it('puts emergency stop first, then failures, home and resources, then info', () => {
    const v = buildMission({ ...base, safety: { locked: true, reason: 'dari HP' },
      tasks: [{ id: '1', title: 'Backup', status: 'failed', due: now - 1, error: 'disk penuh' }, { id: '2', title: 'Laporan', status: 'queued', due: now + 60_000 }, { id: '3', title: 'Jeda', status: 'paused', due: now + 1 }],
      inbox: { unread: 3, latest: [] }, home: { enabled: true, simulated: false, connected: false, devices: [{ name: 'AC', available: false }, { name: 'Lampu', available: true }], routines: 2 },
      system: { ...base.system, freeRamGiB: 1 }, usage: { todayCalls: 5, cloudShare: 0.5, tokensRemaining: 100 } });
    expect(v.attention.map((a) => a.level)).toEqual(['critical', 'warning', 'warning', 'warning', 'warning', 'info', 'info']);
    expect(v.attention[1].text).toMatch(/Backup.*gagal: disk penuh/);
    expect(v.attention.find((a) => a.tab === 'house')?.text).toMatch(/tidak tersambung/);
    expect(v.tasks).toMatchObject({ queued: 1, failed: 1, next: { title: 'Laporan' } });
    expect(v.home).toMatchObject({ devices: 2, unavailable: 1, label: 'Home Assistant terputus' });
  });
  it('labels the simulator and shows only upcoming reminders and live devices', () => {
    const v = buildMission({ ...base, home: { enabled: true, simulated: true, connected: true, devices: [], routines: 0 },
      reminders: [{ title: 'lewat', due: now - 1 }, { title: 'nanti', due: now + 5 }, { title: 'sudah', due: now + 6, fired: true }],
      devices: [{ name: 'HP bara', lastSeenAt: now - 30_000 }, { name: 'HP lama', lastSeenAt: now - 3_600_000 }, { name: 'Dicabut', revoked: true }] });
    expect(v.home?.label).toMatch(/Simulator/);
    expect(v.reminders.map((r) => r.title)).toEqual(['nanti']);
    expect(v.devices).toEqual([{ name: 'HP bara', online: true }, { name: 'HP lama', online: false }]);
  });
});
