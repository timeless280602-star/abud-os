import { randomUUID } from 'node:crypto';
import type { Level } from './guardian';

/**
 * Approval Center (roadmap P2.4): one pending Guardian approval can be answered from the PC dialog
 * or from a trusted phone with "Kontrol PC terbatas". The first answer wins, a late answer is
 * refused, and an unanswered request is denied after a timeout. Level 4 (send/delete/pay) can only
 * be approved on the PC itself; a phone may only refuse it.
 */
export interface PendingApproval { id: string; tool: string; level: Level; label: string; args: string; chatId: string; at: number; expiresAt: number; phoneAllowed: boolean }
export interface ApprovalAnswer { allow: boolean; by: 'pc' | 'phone' | 'timeout' | 'cancel'; device?: string }

export class ApprovalCenter {
  private items = new Map<string, { item: PendingApproval; done: (a: ApprovalAnswer) => void }>();
  private listeners = new Set<() => void>();
  constructor(private now = () => Date.now(), private ttlMs = 120_000) {}
  /** Called whenever a request opens or settles, so the PC approval bar and phone can refresh. */
  onChange(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private changed() { for (const fn of this.listeners) { try { fn(); } catch { /* a listener never breaks approvals */ } } }

  /** Opens a request. `answered` settles with the first answer; `cancel` withdraws it (turn stopped). */
  request(r: { tool: string; level: Level; label: string; args: unknown; chatId: string }): { item: PendingApproval; answered: Promise<ApprovalAnswer>; cancel: () => void } {
    const at = this.now();
    const item: PendingApproval = { id: randomUUID(), tool: r.tool.slice(0, 60), level: r.level, label: r.label, args: safeArgs(r.args), chatId: r.chatId, at, expiresAt: at + this.ttlMs, phoneAllowed: r.level < 4 };
    let settle!: (a: ApprovalAnswer) => void;
    const answered = new Promise<ApprovalAnswer>((res) => { settle = res; });
    const timer = setTimeout(() => this.finish(item.id, { allow: false, by: 'timeout' }), this.ttlMs);
    timer.unref?.();
    this.items.set(item.id, { item, done: (a) => { clearTimeout(timer); settle(a); } });
    this.changed();
    return { item, answered, cancel: () => this.finish(item.id, { allow: false, by: 'cancel' }) };
  }
  /** Requests still waiting, newest first. Expired ones are denied on the way. */
  pending(): PendingApproval[] {
    const t = this.now();
    for (const { item } of [...this.items.values()]) if (item.expiresAt <= t) this.finish(item.id, { allow: false, by: 'timeout' });
    return [...this.items.values()].map((x) => x.item).sort((a, b) => b.at - a.at);
  }
  /** An answer from the PC or a phone. Throws when the request is gone or a phone tries to approve level 4. */
  decide(id: string, allow: boolean, by: 'pc' | 'phone', device?: string): ApprovalAnswer {
    const x = this.items.get(id);
    if (!x || x.item.expiresAt <= this.now()) { if (x) this.finish(id, { allow: false, by: 'timeout' }); throw Error('Permintaan persetujuan sudah tidak berlaku.'); }
    if (by === 'phone' && allow && !x.item.phoneAllowed) throw Error('Tindakan level 4 hanya bisa disetujui di PC.');
    const answer: ApprovalAnswer = { allow, by, ...(device ? { device: device.slice(0, 60) } : {}) };
    this.finish(id, answer);
    return answer;
  }
  private finish(id: string, a: ApprovalAnswer) {
    const x = this.items.get(id); if (!x) return;
    this.items.delete(id); x.done(a);
    this.changed();
  }
}

function safeArgs(args: unknown): string {
  let s: string; try { s = JSON.stringify(args ?? {}); } catch { s = '{}'; }
  // A phone screen is another place the args travel to: hide anything that looks like a secret.
  s = s.replace(/("(?:[^"]*(?:key|token|password|secret|pin|otp)[^"]*)"\s*:\s*)"[^"]*"/gi, '$1"[disamarkan]"');
  return s.length > 240 ? s.slice(0, 240) + '…' : s;
}
