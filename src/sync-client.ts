/**
 * Phone side of ABUD Connect sync: an IndexedDB cache of what the PC shares, an incremental cursor,
 * and an offline queue of writes that are retried with the same opId until the PC answers.
 */
type Call = <T>(method: string, input?: unknown) => Promise<T>;
export interface Item { key: string; id: string; kind: 'conversation' | 'task' | 'reminder' | 'fact'; version: number; data: any }
interface Change { id: string; kind: Item['kind']; op: 'upsert' | 'delete'; version: number; seq: number; sha256: string; data?: unknown }
interface Page { epoch: string; seq: number; full: boolean; changes: Change[]; more: boolean }
export type Write = { opId: string; op: 'reminderAdd'; title: string; due: number } | { opId: string; op: 'taskControl'; id: string; action: 'pause' | 'resume' | 'cancel'; version: number };

const DB = 'abud-sync';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('items', { keyPath: 'key' }); d.createObjectStore('meta'); d.createObjectStore('queue', { keyPath: 'opId' }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? Error('Penyimpanan sinkron tidak tersedia.'));
  });
}
async function run<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => T): Promise<T> {
  const d = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = d.transaction(stores, mode); let out!: T;
      t.oncomplete = () => resolve(out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
      out = fn(t);
    });
  } finally { d.close(); }
}
const all = <T>(store: string) => run([store], 'readonly', (t) => { const req = t.objectStore(store).getAll(); return req; }).then((req) => (req as IDBRequest<T[]>).result);

async function sha256(data: unknown) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Pulls every page since the stored cursor. A full page from the PC replaces the cache. */
export async function pull(call: Call): Promise<{ changed: number; full: boolean }> {
  let cursor = await run(['meta'], 'readonly', (t) => t.objectStore('meta').get('cursor')).then((r) => (r as IDBRequest).result as { epoch: string; seq: number } | undefined);
  let changed = 0, full = false, page: Page;
  do {
    page = await call<Page>('syncPull', cursor ? { cursor } : {});
    for (const c of page.changes) if (c.op === 'upsert' && (await sha256(c.data)) !== c.sha256) throw Error('Data sinkron rusak di perjalanan; tidak disimpan.');
    const first = page.full && !full; full ||= page.full;
    await run(['items', 'meta'], 'readwrite', (t) => {
      const items = t.objectStore('items');
      if (first) items.clear();
      for (const c of page.changes) {
        const key = c.kind + ':' + c.id;
        if (c.op === 'delete') items.delete(key); else items.put({ key, id: c.id, kind: c.kind, version: c.version, data: c.data });
      }
      t.objectStore('meta').put({ epoch: page.epoch, seq: page.seq }, 'cursor');
    });
    changed += page.changes.length; cursor = { epoch: page.epoch, seq: page.seq };
  } while (page.more);
  return { changed, full };
}
export const cached = () => all<Item>('items').catch(() => [] as Item[]);
export const pending = () => all<Write>('queue').catch(() => [] as Write[]);
export const opId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('');
export const enqueue = (w: Write) => run(['queue'], 'readwrite', (t) => { t.objectStore('queue').put(w); });

/** Sends queued writes in order. Network failures keep them queued; answers (ok or conflict) remove them. */
export async function flush(call: Call): Promise<string[]> {
  const notes: string[] = [];
  for (const w of await pending()) {
    let r: { ok: boolean; reason?: string };
    try { r = await call('syncWrite', w); } catch (e) {
      const msg = (e as Error).message;
      if (/fetch|network|Failed|PC tidak merespons/i.test(msg)) { notes.push('Belum terkirim (PC tidak terjangkau); dicoba lagi nanti.'); break; }
      r = { ok: false, reason: msg };
    }
    await run(['queue'], 'readwrite', (t) => { t.objectStore('queue').delete(w.opId); });
    notes.push((w.op === 'reminderAdd' ? 'Pengingat "' + w.title + '"' : 'Tugas') + (r.ok ? ' terkirim.' : ': ' + (r.reason ?? 'ditolak PC.')));
  }
  return notes;
}
export const forgetSync = () => run(['items', 'meta', 'queue'], 'readwrite', (t) => { t.objectStore('items').clear(); t.objectStore('meta').clear(); t.objectStore('queue').clear(); }).catch(() => {});
