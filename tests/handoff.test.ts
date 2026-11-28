import { describe, expect, it } from 'vitest';
import { HANDOFF_TTL, HandoffQueue } from '../shared/handoff';
import { methodPermission } from '../electron/connect/signed-http';

describe('cross-device handoff (F19)', () => {
  it('delivers once per device, newest wins, expires after a day', () => {
    let t = 1000;
    const q = new HandoffQueue(() => t);
    q.push({ id: '1', chatId: 'a', title: 'A', deviceId: 'hp' });
    q.push({ id: '2', chatId: 'b', title: 'B', deviceId: 'hp' });
    q.push({ id: '3', chatId: 'c', title: 'C', deviceId: 'tablet' });
    expect(q.take('hp')?.chatId).toBe('b');
    expect(q.take('hp')).toBeUndefined();
    t += HANDOFF_TTL + 1;
    expect(q.pendingFor('tablet')).toBe(false);
    expect(q.take('tablet')).toBeUndefined();
  });
  it('phone handoff methods need a chat-permitted signed device', () => {
    expect(methodPermission('handoffToPc')).toBe('chat');
    expect(methodPermission('handoffPull')).toBe('chat');
    expect(methodPermission('handoffToPhone')).toBeUndefined();
  });
});
