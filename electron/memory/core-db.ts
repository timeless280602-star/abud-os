import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

/**
 * Memory Core (roadmap P1.3/P1.4): projects with a log of decisions, next actions, notes, checkpoints
 * and the owner's turns, searchable with SQLite FTS5 (node:sqlite, built into Electron's Node).
 * When node:sqlite is unavailable the same API runs on an atomic JSON file with token search, so the
 * feature never disappears on an older runtime. Everything stays on this device.
 */
export type EventKind = 'note' | 'decision' | 'next' | 'checkpoint' | 'turn' | 'done';
export interface Project { id: string; name: string; status: 'active' | 'done'; created: string; updated: string }
export interface ProjectEvent { id: string; projectId: string; kind: EventKind; text: string; at: string; chatId?: string; resolved?: boolean }
export interface SearchHit { project: Project; event?: ProjectEvent; score: number }

export interface MemoryCore {
  readonly engine: 'sqlite' | 'json';
  createProject(name: string): Project;
  projects(): Project[];
  project(id: string): Project | undefined;
  rename(id: string, name: string): void;
  setStatus(id: string, status: Project['status']): void;
  current(): Project | undefined;
  setCurrent(id: string | undefined): void;
  add(projectId: string, kind: EventKind, text: string, chatId?: string): ProjectEvent;
  resolveNext(projectId: string, query: string): ProjectEvent | undefined;
  events(projectId: string, limit?: number): ProjectEvent[];
  search(query: string, limit?: number): SearchHit[];
  /** RC24: bring in a project and its events from a memory export; ids already present are skipped. */
  importProject(p: Project, events: ProjectEvent[]): { project: boolean; events: number };
  /** RC24: drop events (memory tidy-up); returns how many were removed. */
  removeEvents(ids: string[]): number;
  close(): void;
}

const now = () => new Date().toISOString();
const clean = (s: string, max: number) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const tokens = (s: string) => clean(s, 2000).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1);
/** FTS5 query from free text: quoted prefix terms joined by OR, so punctuation can never be syntax. */
export function ftsQuery(q: string): string { return [...new Set(tokens(q))].slice(0, 12).map(w => `"${w.replace(/"/g, '')}"*`).join(' OR '); }

class SqliteCore implements MemoryCore {
  readonly engine = 'sqlite' as const;
  private db: any;
  constructor(file: string, Database: any) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(rowid INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL, chat_id TEXT, resolved INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS events_project ON events(project_id, rowid);
      CREATE VIRTUAL TABLE IF NOT EXISTS events_fts USING fts5(text, content='events', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
      CREATE VIRTUAL TABLE IF NOT EXISTS projects_fts USING fts5(id UNINDEXED, name, tokenize='unicode61 remove_diacritics 2');
      CREATE TRIGGER IF NOT EXISTS events_ai AFTER INSERT ON events BEGIN INSERT INTO events_fts(rowid, text) VALUES (new.rowid, new.text); END;
      CREATE TRIGGER IF NOT EXISTS events_ad AFTER DELETE ON events BEGIN INSERT INTO events_fts(events_fts, rowid, text) VALUES('delete', old.rowid, old.text); END;
      INSERT OR IGNORE INTO meta(key, value) VALUES ('schema', '1');`);
  }
  private row = (r: any): Project => ({ id: r.id, name: r.name, status: r.status, created: r.created, updated: r.updated });
  private ev = (r: any): ProjectEvent => ({ id: r.id, projectId: r.project_id, kind: r.kind, text: r.text, at: r.at, ...(r.chat_id ? { chatId: r.chat_id } : {}), ...(r.resolved ? { resolved: true } : {}) });
  createProject(name: string) {
    const p: Project = { id: randomUUID(), name: clean(name, 80) || 'Proyek tanpa nama', status: 'active', created: now(), updated: now() };
    this.db.prepare('INSERT INTO projects(id,name,status,created,updated) VALUES (?,?,?,?,?)').run(p.id, p.name, p.status, p.created, p.updated);
    this.db.prepare('INSERT INTO projects_fts(id,name) VALUES (?,?)').run(p.id, p.name);
    return p;
  }
  projects() { return this.db.prepare('SELECT * FROM projects ORDER BY updated DESC').all().map(this.row); }
  project(id: string) { const r = this.db.prepare('SELECT * FROM projects WHERE id=?').get(id); return r ? this.row(r) : undefined; }
  rename(id: string, name: string) { const n = clean(name, 80); if (!n) return; this.db.prepare('UPDATE projects SET name=?, updated=? WHERE id=?').run(n, now(), id); this.db.prepare('DELETE FROM projects_fts WHERE id=?').run(id); this.db.prepare('INSERT INTO projects_fts(id,name) VALUES (?,?)').run(id, n); }
  setStatus(id: string, status: Project['status']) { this.db.prepare('UPDATE projects SET status=?, updated=? WHERE id=?').run(status, now(), id); }
  current() { const r = this.db.prepare("SELECT value FROM meta WHERE key='current'").get(); return r?.value ? this.project(r.value) : undefined; }
  setCurrent(id: string | undefined) { if (id) this.db.prepare("INSERT INTO meta(key,value) VALUES ('current',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(id); else this.db.prepare("DELETE FROM meta WHERE key='current'").run(); }
  add(projectId: string, kind: EventKind, text: string, chatId?: string) {
    const e: ProjectEvent = { id: randomUUID(), projectId, kind, text: clean(text, kind === 'turn' ? 400 : 1200), at: now(), ...(chatId ? { chatId } : {}) };
    if (!e.text) throw Error('Isi catatan proyek kosong.');
    this.db.prepare('INSERT INTO events(id,project_id,kind,text,at,chat_id) VALUES (?,?,?,?,?,?)').run(e.id, projectId, kind, e.text, e.at, chatId ?? null);
    this.db.prepare('UPDATE projects SET updated=? WHERE id=?').run(e.at, projectId);
    // Owner turns are context, not history to keep forever: the newest 200 per project.
    if (kind === 'turn') this.db.prepare("DELETE FROM events WHERE project_id=? AND kind='turn' AND rowid NOT IN (SELECT rowid FROM events WHERE project_id=? AND kind='turn' ORDER BY rowid DESC LIMIT 200)").run(projectId, projectId);
    return e;
  }
  resolveNext(projectId: string, query: string) {
    const open = this.db.prepare("SELECT * FROM events WHERE project_id=? AND kind='next' AND resolved=0 ORDER BY rowid DESC").all(projectId).map(this.ev);
    const hit = bestMatch(open, query); if (!hit) return undefined;
    this.db.prepare('UPDATE events SET resolved=1 WHERE id=?').run(hit.id); return { ...hit, resolved: true };
  }
  events(projectId: string, limit = 200) { return this.db.prepare('SELECT * FROM (SELECT * FROM events WHERE project_id=? ORDER BY rowid DESC LIMIT ?) ORDER BY rowid').all(projectId, limit).map(this.ev); }
  search(query: string, limit = 8): SearchHit[] {
    const q = ftsQuery(query); if (!q) return [];
    const out = new Map<string, SearchHit>();
    for (const r of this.db.prepare('SELECT id, bm25(projects_fts) s FROM projects_fts WHERE projects_fts MATCH ? ORDER BY s LIMIT ?').all(q, limit)) { const p = this.project(r.id); if (p) out.set(p.id, { project: p, score: 10 - r.s }); }
    for (const r of this.db.prepare('SELECT e.*, bm25(events_fts) s FROM events_fts JOIN events e ON e.rowid=events_fts.rowid WHERE events_fts MATCH ? ORDER BY s LIMIT ?').all(q, limit * 3)) {
      const p = this.project(r.project_id); if (!p) continue; const score = -r.s;
      const old = out.get(p.id); if (!old || old.score < score) out.set(p.id, { project: p, event: old?.event ?? this.ev(r), score: Math.max(score, old?.score ?? 0) });
    }
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }
  importProject(p: Project, events: ProjectEvent[]) {
    let project = false, added = 0;
    this.db.exec('BEGIN');
    try {
      if (!this.project(p.id)) {
        this.db.prepare('INSERT INTO projects(id,name,status,created,updated) VALUES (?,?,?,?,?)').run(p.id, clean(p.name, 80) || 'Proyek tanpa nama', p.status === 'done' ? 'done' : 'active', p.created, p.updated);
        this.db.prepare('INSERT INTO projects_fts(id,name) VALUES (?,?)').run(p.id, clean(p.name, 80));
        project = true;
      }
      const has = this.db.prepare('SELECT 1 FROM events WHERE id=?');
      const ins = this.db.prepare('INSERT INTO events(id,project_id,kind,text,at,chat_id,resolved) VALUES (?,?,?,?,?,?,?)');
      for (const e of events) { if (has.get(e.id)) continue; ins.run(e.id, p.id, e.kind, clean(e.text, e.kind === 'turn' ? 400 : 1200), e.at, null, e.resolved ? 1 : 0); added++; }
      this.db.exec('COMMIT');
    } catch (err) { this.db.exec('ROLLBACK'); throw err; }
    return { project, events: added };
  }
  removeEvents(ids: string[]) {
    if (!ids.length) return 0;
    const del = this.db.prepare('DELETE FROM events WHERE id=?'); let n = 0;
    this.db.exec('BEGIN');
    try { for (const id of ids) n += Number(del.run(id).changes ?? 0); this.db.exec('COMMIT'); } catch (err) { this.db.exec('ROLLBACK'); throw err; }
    return n;
  }
  close() { try { this.db.close(); } catch { /* already closed */ } }
}

interface JsonData { current?: string; projects: Project[]; events: ProjectEvent[] }
class JsonCore implements MemoryCore {
  readonly engine = 'json' as const;
  private d: JsonData = { projects: [], events: [] };
  constructor(private file: string) {
    try { if (file !== ':memory:' && existsSync(file)) { const v = JSON.parse(readFileSync(file, 'utf8')); if (Array.isArray(v?.projects) && Array.isArray(v?.events)) this.d = v; } } catch { /* corrupt file: start empty, never overwrite until next write */ }
  }
  private save() { if (this.file === ':memory:') return; mkdirSync(dirname(this.file), { recursive: true }); const tmp = this.file + '.tmp'; writeFileSync(tmp, JSON.stringify(this.d), { mode: 0o600 }); renameSync(tmp, this.file); }
  createProject(name: string) { const p: Project = { id: randomUUID(), name: clean(name, 80) || 'Proyek tanpa nama', status: 'active', created: now(), updated: now() }; this.d.projects.push(p); this.save(); return { ...p }; }
  projects() { return [...this.d.projects].sort((a, b) => b.updated.localeCompare(a.updated)).map(p => ({ ...p })); }
  project(id: string) { const p = this.d.projects.find(x => x.id === id); return p ? { ...p } : undefined; }
  private touch(id: string, at = now()) { const p = this.d.projects.find(x => x.id === id); if (p) p.updated = at; }
  rename(id: string, name: string) { const p = this.d.projects.find(x => x.id === id); const n = clean(name, 80); if (p && n) { p.name = n; this.touch(id); this.save(); } }
  setStatus(id: string, status: Project['status']) { const p = this.d.projects.find(x => x.id === id); if (p) { p.status = status; this.touch(id); this.save(); } }
  current() { return this.d.current ? this.project(this.d.current) : undefined; }
  setCurrent(id: string | undefined) { this.d.current = id; this.save(); }
  add(projectId: string, kind: EventKind, text: string, chatId?: string) {
    const e: ProjectEvent = { id: randomUUID(), projectId, kind, text: clean(text, kind === 'turn' ? 400 : 1200), at: now(), ...(chatId ? { chatId } : {}) };
    if (!e.text) throw Error('Isi catatan proyek kosong.');
    this.d.events.push(e); this.touch(projectId, e.at);
    if (kind === 'turn') { const turns = this.d.events.filter(x => x.projectId === projectId && x.kind === 'turn'); if (turns.length > 200) { const drop = new Set(turns.slice(0, turns.length - 200).map(x => x.id)); this.d.events = this.d.events.filter(x => !drop.has(x.id)); } }
    this.save(); return { ...e };
  }
  resolveNext(projectId: string, query: string) { const open = this.d.events.filter(e => e.projectId === projectId && e.kind === 'next' && !e.resolved).reverse(); const hit = bestMatch(open, query); if (!hit) return undefined; const e = this.d.events.find(x => x.id === hit.id)!; e.resolved = true; this.save(); return { ...e }; }
  events(projectId: string, limit = 200) { return this.d.events.filter(e => e.projectId === projectId).slice(-limit).map(e => ({ ...e })); }
  search(query: string, limit = 8): SearchHit[] {
    const q = new Set(tokens(query)); if (!q.size) return [];
    const score = (s: string) => { const t = tokens(s); return t.filter(w => [...q].some(x => w.startsWith(x))).length / Math.sqrt(t.length + 1); };
    const out = new Map<string, SearchHit>();
    for (const p of this.d.projects) { const s = score(p.name) * 3; if (s > 0) out.set(p.id, { project: { ...p }, score: s }); }
    for (const e of this.d.events) { const s = score(e.text); if (s <= 0) continue; const p = this.project(e.projectId); if (!p) continue; const old = out.get(p.id); if (!old || old.score < s) out.set(p.id, { project: p, event: old?.event ?? { ...e }, score: Math.max(s, old?.score ?? 0) }); }
    return [...out.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }
  importProject(p: Project, events: ProjectEvent[]) {
    let project = false, added = 0;
    if (!this.d.projects.some(x => x.id === p.id)) { this.d.projects.push({ id: p.id, name: clean(p.name, 80) || 'Proyek tanpa nama', status: p.status === 'done' ? 'done' : 'active', created: p.created, updated: p.updated }); project = true; }
    const have = new Set(this.d.events.map(e => e.id));
    for (const e of events) { if (have.has(e.id)) continue; this.d.events.push({ id: e.id, projectId: p.id, kind: e.kind, text: clean(e.text, e.kind === 'turn' ? 400 : 1200), at: e.at, ...(e.resolved ? { resolved: true } : {}) }); added++; }
    if (project || added) this.save();
    return { project, events: added };
  }
  removeEvents(ids: string[]) { const drop = new Set(ids); const before = this.d.events.length; this.d.events = this.d.events.filter(e => !drop.has(e.id)); const n = before - this.d.events.length; if (n) this.save(); return n; }
  close() { /* nothing open */ }
}

function bestMatch(items: ProjectEvent[], query: string): ProjectEvent | undefined {
  const q = tokens(query); if (!items.length) return undefined;
  if (!q.length || /^(?:semua|itu|yang tadi|terakhir)$/i.test(query.trim())) return items[0];
  let best: ProjectEvent | undefined, top = 0;
  for (const e of items) { const t = new Set(tokens(e.text)); const s = q.filter(w => [...t].some(x => x.startsWith(w))).length / q.length; if (s > top) { top = s; best = e; } }
  return top >= 0.5 ? best : undefined;
}

/** Opens the Memory Core: SQLite FTS5 when the runtime has node:sqlite, else the JSON fallback. */
export function openMemoryCore(file: string, options: { forceJson?: boolean } = {}): MemoryCore {
  if (!options.forceJson) {
    try {
      const req = createRequire(__filename);
      const { DatabaseSync } = req('node:sqlite');
      return new SqliteCore(file, DatabaseSync);
    } catch { /* older runtime or FTS5 missing: fall back */ }
  }
  return new JsonCore(file === ':memory:' ? ':memory:' : file.replace(/\.db$/, '.json'));
}
