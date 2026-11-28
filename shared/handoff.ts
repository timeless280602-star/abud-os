/**
 * F19 cross-device handoff: continue the same conversation on the other device, mid-way.
 * Both sides already share one chat store on the PC, so a handoff only says "open chat X there".
 * PC → phone: queued here for one trusted device and collected on its next sync (kept 24 h).
 * Phone → PC: delivered at once as an event and an inbox entry; nothing runs automatically.
 */
export interface Handoff { id: string; chatId: string; title: string; at: number; deviceId: string }
export const HANDOFF_TTL = 24 * 3_600_000;

export class HandoffQueue {
  private items: Handoff[] = [];
  constructor(private now: () => number = Date.now) {}
  private live() { return this.items.filter((x) => this.now() - x.at < HANDOFF_TTL); }
  /** A newer handoff to the same device replaces the older one. */
  push(h: Omit<Handoff, 'at'>): Handoff {
    const item = { ...h, at: this.now() };
    this.items = [...this.live().filter((x) => x.deviceId !== h.deviceId), item].slice(-20);
    return item;
  }
  /** Returns and removes the handoff waiting for this device. */
  take(deviceId: string): Handoff | undefined {
    const mine = this.live().find((x) => x.deviceId === deviceId);
    this.items = this.live().filter((x) => x !== mine);
    return mine;
  }
  pendingFor(deviceId: string) { return this.live().some((x) => x.deviceId === deviceId); }
}
