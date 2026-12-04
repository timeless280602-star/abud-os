/**
 * ABUD Connect sync: the PC is the source of truth; trusted devices pull incremental changes.
 *
 * - Every item has a persistent id, a version that increases when its content hash changes, and a
 *   SHA-256 the client checks (integrity, deduplication).
 * - Deletions propagate as tombstones. A cursor is {epoch, seq}; an unknown epoch (PC restarted)
 *   makes the client do a full resync instead of trusting stale state.
 * - Writes from devices carry an opId (idempotent: a retried op returns the first result) and,
 *   for existing items, the version the device saw (stale version = conflict, nothing changed).
 */
import { createHash, randomBytes } from 'node:crypto';

export type SyncKind = 'conversation' | 'task' | 'reminder' | 'fact';
export interface SyncChange { id: string; kind: SyncKind; op: 'upsert' | 'delete'; version: number; seq: number; sha256: string; data?: unknown }
export interface SyncCursor { epoch: string; seq: number }
export interface SyncPage { epoch: string; seq: number; full: boolean; changes: SyncChange[]; more: boolean }

const hash = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex');

export class SyncLog {
  readonly epoch = randomBytes(8).toString('base64url');
  private seq = 0;
  private items = new Map<string, { kind: SyncKind; version: number; seq: number; sha256: string; deleted: boolean; data?: unknown }>();
  private ops = new Map<string, unknown>();

  /** Records the current snapshot of one kind: new or changed items get a new version, missing ones a tombstone. */
  observe(kind: SyncKind, snapshot: { id: string; data: unknown }[]) {
    const seen = new Set<string>();
    for (const { id, data } of snapshot) {
      const key = kind + ':' + id; seen.add(key);
      const sha = hash(data), cur = this.items.get(key);
      if (cur && !cur.deleted && cur.sha256 === sha) { cur.data = data; continue; }
      this.items.set(key, { kind, version: (cur?.version ?? 0) + 1, seq: ++this.seq, sha256: sha, deleted: false, data });
    }
    for (const [key, cur] of this.items) {
      if (cur.kind !== kind || seen.has(key) || cur.deleted) continue;
      this.items.set(key, { kind, version: cur.version + 1, seq: ++this.seq, sha256: '', deleted: true });
    }
  }
  version(kind: SyncKind, id: string) { const c = this.items.get(kind + ':' + id); return c && !c.deleted ? c.version : undefined; }

  /** Changes after the cursor for the allowed kinds, oldest first, at most `limit`. */
  pull(cursor: SyncCursor | undefined, kinds: ReadonlySet<SyncKind>, limit = 200): SyncPage {
    // The cursor is bound to the allowed kinds: a permission change forces a full resync, so newly
    // shared items are not skipped and items no longer shared are dropped from the device.
    const epoch = this.epoch + '.' + [...kinds].map((k) => k[0]).sort().join('');
    const full = !cursor || cursor.epoch !== epoch || cursor.seq > this.seq;
    const after = full ? 0 : cursor!.seq;
    const all = [...this.items.entries()]
      .filter(([, c]) => kinds.has(c.kind) && c.seq > after && !(full && c.deleted))
      .sort((a, b) => a[1].seq - b[1].seq);
    const page = all.slice(0, limit);
    const changes = page.map(([key, c]) => ({ id: key.slice(c.kind.length + 1), kind: c.kind, op: c.deleted ? 'delete' as const : 'upsert' as const, version: c.version, seq: c.seq, sha256: c.sha256, ...(c.deleted ? {} : { data: c.data }) }));
    const last = page.length ? page[page.length - 1][1].seq : (full ? this.seq : after);
    return { epoch, seq: page.length < all.length ? last : Math.max(last, full ? this.seq : after), full, changes, more: page.length < all.length };
  }

  /** Idempotent write: the same opId returns the first result without running again. */
  async once<T>(opId: string, run: () => Promise<T> | T): Promise<T> {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(opId)) throw Error('opId tidak valid.');
    if (this.ops.has(opId)) return this.ops.get(opId) as T;
    const result = await run();
    this.ops.set(opId, result);
    if (this.ops.size > 500) this.ops.delete(this.ops.keys().next().value!);
    return result;
  }
}

export const syncHash = hash;
