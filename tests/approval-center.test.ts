import { describe, expect, it } from 'vitest';
import { ApprovalCenter } from '../electron/approval-center';

const req = (c: ApprovalCenter, level: 0 | 1 | 2 | 3 | 4 = 2, args: unknown = { url: 'https://example.com' }) => c.request({ tool: 'open_url', level, label: 'buka & web', args, chatId: 'c1' });

describe('approval center', () => {
  it('lists a pending request and settles with the phone answer', async () => {
    const c = new ApprovalCenter();
    const r = req(c);
    expect(c.pending().map((p) => p.id)).toEqual([r.item.id]);
    expect(c.decide(r.item.id, true, 'phone', 'iPhone')).toEqual({ allow: true, by: 'phone', device: 'iPhone' });
    await expect(r.answered).resolves.toEqual({ allow: true, by: 'phone', device: 'iPhone' });
    expect(c.pending()).toEqual([]);
  });
  it('the first answer wins and a late answer is refused', async () => {
    const c = new ApprovalCenter();
    const r = req(c);
    c.decide(r.item.id, false, 'pc');
    expect(() => c.decide(r.item.id, true, 'phone')).toThrow(/tidak berlaku/);
    await expect(r.answered).resolves.toMatchObject({ allow: false, by: 'pc' });
  });
  it('a phone can refuse level 4 but never approve it', async () => {
    const c = new ApprovalCenter();
    const r = req(c, 4);
    expect(r.item.phoneAllowed).toBe(false);
    expect(() => c.decide(r.item.id, true, 'phone')).toThrow(/hanya bisa disetujui di PC/);
    expect(c.pending()).toHaveLength(1);
    c.decide(r.item.id, false, 'phone');
    await expect(r.answered).resolves.toMatchObject({ allow: false });
  });
  it('denies an unanswered request after the timeout', async () => {
    let t = 1000; const c = new ApprovalCenter(() => t, 50);
    const r = req(c);
    t += 60;
    expect(c.pending()).toEqual([]);
    await expect(r.answered).resolves.toEqual({ allow: false, by: 'timeout' });
    expect(() => c.decide(r.item.id, true, 'pc')).toThrow();
  });
  it('the real timer denies too', async () => {
    const c = new ApprovalCenter(Date.now, 20);
    await expect(req(c).answered).resolves.toMatchObject({ allow: false, by: 'timeout' });
  });
  it('cancel withdraws the request', async () => {
    const c = new ApprovalCenter();
    const r = req(c); r.cancel();
    await expect(r.answered).resolves.toMatchObject({ allow: false, by: 'cancel' });
    expect(c.pending()).toEqual([]);
  });
  it('hides secret-looking args and caps their length', () => {
    const c = new ApprovalCenter();
    const r = req(c, 3, { apiKey: 'sk-123', text: 'x'.repeat(500) });
    expect(r.item.args).not.toContain('sk-123');
    expect(r.item.args).toContain('[disamarkan]');
    expect(r.item.args.length).toBeLessThanOrEqual(241);
  });
  it('tells listeners when a request opens and settles', () => {
    const c = new ApprovalCenter(); let n = 0;
    const off = c.onChange(() => n++);
    const r = req(c); expect(n).toBe(1);
    c.decide(r.item.id, true, 'pc'); expect(n).toBe(2);
    off(); req(c).cancel(); expect(n).toBe(2);
  });
});
