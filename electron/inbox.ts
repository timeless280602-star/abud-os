/**
 * F15 Universal Inbox: one local list for what ABUD wants the owner to see — monitor events,
 * reminders, finished or failed tasks, ABUD Home routines, actions from trusted devices, and
 * unread Gmail subjects when Google is connected and the owner asks to refresh.
 * Stored next to the other ABUD data (owner-only file mode); nothing here is sent anywhere.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

export type InboxSource = 'monitor' | 'reminder' | 'task' | 'home' | 'connect' | 'gmail';
export interface InboxItem { id: string; source: InboxSource; title: string; detail: string; at: number; read: boolean; ref?: string }
const MAX = 300;
const clean = (s: string, n: number) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f‪-‮⁦-⁩]/g, ' ').trim().slice(0, n);

export class Inbox {
  private items: InboxItem[] = [];
  constructor(private file?: string, private now: () => number = Date.now) {
    if (file && existsSync(file)) {
      try { const v = JSON.parse(readFileSync(file, 'utf8')); if (Array.isArray(v?.items)) this.items = v.items.filter((x: InboxItem) => x && typeof x.id === 'string' && typeof x.title === 'string').slice(0, MAX); } catch { /* corrupt inbox starts empty */ }
    }
  }
  private save() {
    if (!this.file) return;
    const tmp = this.file + '.' + randomUUID() + '.tmp';
    writeFileSync(tmp, JSON.stringify({ v: 1, items: this.items }), { mode: 0o600 }); renameSync(tmp, this.file);
  }
  /** Adds an item; an item with the same source+ref is not added twice (e.g. the same email). */
  add(source: InboxSource, title: string, detail = '', ref?: string): InboxItem | undefined {
    if (ref && this.items.some((i) => i.source === source && i.ref === ref)) return undefined;
    const item: InboxItem = { id: randomUUID(), source, title: clean(title, 200) || '(tanpa judul)', detail: clean(detail, 1000), at: this.now(), read: false, ...(ref ? { ref: clean(ref, 200) } : {}) };
    this.items.unshift(item);
    this.items = this.items.slice(0, MAX);
    this.save();
    return item;
  }
  list(filter: { source?: InboxSource; unread?: boolean } = {}) {
    return this.items.filter((i) => (!filter.source || i.source === filter.source) && (!filter.unread || !i.read));
  }
  unread() { return this.items.filter((i) => !i.read).length; }
  markRead(id: string | 'all') { for (const i of this.items) if (id === 'all' || i.id === id) i.read = true; this.save(); }
  remove(id: string) { this.items = this.items.filter((i) => i.id !== id); this.save(); }
  clearRead() { this.items = this.items.filter((i) => !i.read); this.save(); }
}
