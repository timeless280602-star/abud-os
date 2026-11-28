import { describe, expect, it } from 'vitest';
import { SyncLog, syncHash, type SyncKind } from '../electron/connect/sync';

const K = (...k: SyncKind[]) => new Set<SyncKind>(k);
describe('incremental sync log', () => {
  it('full sync first, then only changes, with versions and integrity hashes', () => {
    const s = new SyncLog();
    s.observe('task', [{ id: 'a', data: { title: 'A', status: 'queued' } }, { id: 'b', data: { title: 'B', status: 'queued' } }]);
    const p1 = s.pull(undefined, K('task'));
    expect(p1).toMatchObject({ full: true, more: false });
    expect(p1.changes.map((c) => [c.id, c.version, c.op])).toEqual([['a', 1, 'upsert'], ['b', 1, 'upsert']]);
    expect(p1.changes[0].sha256).toBe(syncHash({ title: 'A', status: 'queued' }));
    s.observe('task', [{ id: 'a', data: { title: 'A', status: 'queued' } }, { id: 'b', data: { title: 'B', status: 'done' } }]);
    const p2 = s.pull(p1, K('task'));
    expect(p2.full).toBe(false);
    expect(p2.changes.map((c) => [c.id, c.version])).toEqual([['b', 2]]);
    expect(s.pull(p2, K('task')).changes).toEqual([]);
  });
  it('propagates deletions as tombstones, but not into a fresh full sync', () => {
    const s = new SyncLog();
    s.observe('reminder', [{ id: 'r1', data: { t: 1 } }, { id: 'r2', data: { t: 2 } }]);
    const p1 = s.pull(undefined, K('reminder'));
    s.observe('reminder', [{ id: 'r2', data: { t: 2 } }]);
    expect(s.pull(p1, K('reminder')).changes).toMatchObject([{ id: 'r1', op: 'delete', version: 2 }]);
    expect(s.pull(undefined, K('reminder')).changes.map((c) => c.id)).toEqual(['r2']);
  });
  it('a cursor from another epoch (PC restarted) forces a full resync', () => {
    const a = new SyncLog(), b = new SyncLog();
    b.observe('task', [{ id: 'x', data: 1 }]);
    const pa = a.pull(undefined, K('task'));
    expect(b.pull(pa, K('task'))).toMatchObject({ full: true, changes: [{ id: 'x' }] });
  });
  it('only the kinds the device may see', () => {
    const s = new SyncLog();
    s.observe('conversation', [{ id: 'c', data: { title: 'pribadi' } }]);
    s.observe('task', [{ id: 't', data: 1 }]);
    expect(s.pull(undefined, K('task')).changes.map((c) => c.kind)).toEqual(['task']);
  });
  it('pages large changes without losing any', () => {
    const s = new SyncLog();
    s.observe('task', Array.from({ length: 5 }, (_, i) => ({ id: 't' + i, data: i })));
    const ids: string[] = [];
    let cur = undefined as undefined | { epoch: string; seq: number }, page;
    do { page = s.pull(cur, K('task'), 2); ids.push(...page.changes.map((c) => c.id)); cur = page; } while (page.more);
    expect(ids).toEqual(['t0', 't1', 't2', 't3', 't4']);
  });
  it('a permission change (different kinds) forces a full resync', () => {
    const s = new SyncLog();
    s.observe('task', [{ id: 't', data: 1 }]);
    s.observe('reminder', [{ id: 'r', data: 2 }]);
    const p1 = s.pull(undefined, K('task'));
    expect(s.pull(p1, K('task'))).toMatchObject({ full: false, changes: [] });
    const p2 = s.pull(p1, K('task', 'reminder'));
    expect(p2.full).toBe(true);
    expect(p2.changes.map((c) => c.id).sort()).toEqual(['r', 't']);
  });
  it('writes are idempotent per opId', async () => {
    const s = new SyncLog();
    let runs = 0;
    const op = () => s.once('op-12345678', () => ({ n: ++runs }));
    expect(await op()).toEqual({ n: 1 });
    expect(await op()).toEqual({ n: 1 });
    expect(runs).toBe(1);
    await expect(s.once('bad', () => 1)).rejects.toThrow(/opId/);
  });
});
