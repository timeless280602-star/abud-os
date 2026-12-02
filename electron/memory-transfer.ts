// RC24 (roadmap MEM-08): ABUD's memory as one portable, passphrase-encrypted file.
// The on-disk memory is encrypted with the OS keychain (safeStorage), which ties it to this computer and
// this user. An export re-encrypts it with a passphrase the owner chooses (scrypt + AES-256-GCM), so it can be
// moved to a new laptop or kept as an off-site copy. Import only adds: nothing that is already there is replaced.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import type { PreferenceMemory } from './personal-memory';
import type { Project, ProjectEvent, EventKind } from './memory/core-db';
import { WORKING_MEMORY_FIELDS, mergeField, type WorkingMemoryField } from './memory/working-memory';

export const MAGIC = Buffer.from('ABUDMEM1');
const SALT = 16, IV = 12, TAG = 16;
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const MAX_EXPORT = 8 * 1024 * 1024;
const KINDS: EventKind[] = ['note', 'decision', 'next', 'checkpoint', 'turn', 'done'];

export type MemoryBundle = {
  format: 'abud-memory';
  version: 1;
  createdAt: string;
  appVersion: string;
  personal: PreferenceMemory[];
  profile: string;
  projects: { project: Project; events: ProjectEvent[] }[];
};

export function passphraseProblem(p: unknown): string | undefined {
  if (typeof p !== 'string') return 'Frasa sandi tidak valid.';
  if (p.length < 8) return 'Frasa sandi minimal 8 karakter.';
  if (p.length > 200) return 'Frasa sandi maksimal 200 karakter.';
  if (/^(.)\1+$/.test(p) || /^(?:12345678|password|abcdefgh|qwertyui)/i.test(p)) return 'Frasa sandi terlalu mudah ditebak.';
  return undefined;
}

export function sealBundle(bundle: MemoryBundle, passphrase: string, rand: (n: number) => Buffer = randomBytes): Buffer {
  const problem = passphraseProblem(passphrase); if (problem) throw Error(problem);
  const salt = rand(SALT), iv = rand(IV);
  const key = scryptSync(passphrase.normalize('NFKC'), salt, 32, SCRYPT);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(MAGIC);
  const body = Buffer.concat([cipher.update(JSON.stringify(bundle), 'utf8'), cipher.final()]);
  key.fill(0);
  const out = Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
  if (out.length > MAX_EXPORT) throw Error('Memori terlalu besar untuk diekspor.');
  return out;
}

export function openBundle(file: Buffer, passphrase: string): MemoryBundle {
  if (!Buffer.isBuffer(file) || file.length > MAX_EXPORT || file.length < MAGIC.length + SALT + IV + TAG + 2 || !file.subarray(0, MAGIC.length).equals(MAGIC)) throw Error('Ini bukan file ekspor memori ABUD.');
  if (typeof passphrase !== 'string' || !passphrase) throw Error('Masukkan frasa sandi file ini.');
  let o = MAGIC.length;
  const salt = file.subarray(o, o += SALT), iv = file.subarray(o, o += IV), tag = file.subarray(o, o += TAG), body = file.subarray(o);
  const key = scryptSync(passphrase.normalize('NFKC'), salt, 32, SCRYPT);
  let json: string;
  try {
    const d = createDecipheriv('aes-256-gcm', key, iv); d.setAAD(MAGIC); d.setAuthTag(tag);
    json = Buffer.concat([d.update(body), d.final()]).toString('utf8');
  } catch { throw Error('Frasa sandi salah atau file rusak.'); }
  finally { key.fill(0); }
  let raw: unknown; try { raw = JSON.parse(json); } catch { throw Error('Isi file ekspor rusak.'); }
  return validateBundle(raw);
}

const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
const iso = (v: unknown) => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v);

/** Strict shape check; anything odd makes the whole file unusable rather than half-imported. */
export function validateBundle(raw: unknown): MemoryBundle {
  const bad = () => Error('Isi file ekspor tidak sesuai format ABUD.');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad();
  const b = raw as Record<string, unknown>;
  if (b.format !== 'abud-memory' || b.version !== 1 || !iso(b.createdAt) || !str(b.appVersion, 40) || !Array.isArray(b.personal) || !str(b.profile, 20000) || !Array.isArray(b.projects)) throw bad();
  if (b.personal.length > 50 || b.projects.length > 500) throw bad();
  for (const m of b.personal as unknown[]) { const x = m as Record<string, unknown>; if (!x || !str(x.key, 48) || !str(x.value, 240) || !iso(x.updated)) throw bad(); }
  for (const item of b.projects as unknown[]) {
    const x = item as Record<string, unknown>; const p = x?.project as Record<string, unknown>;
    if (!p || !id(p.id) || !str(p.name, 80) || (p.status !== 'active' && p.status !== 'done') || !iso(p.created) || !iso(p.updated) || !Array.isArray(x.events) || x.events.length > 2000) throw bad();
    for (const e of x.events as unknown[]) { const v = e as Record<string, unknown>; if (!v || !id(v.id) || !KINDS.includes(v.kind as EventKind) || !str(v.text, 1200) || !iso(v.at)) throw bad(); }
  }
  return {
    format: 'abud-memory', version: 1, createdAt: b.createdAt as string, appVersion: b.appVersion as string,
    personal: (b.personal as PreferenceMemory[]).map(m => ({ key: m.key, value: m.value, updated: m.updated })),
    profile: b.profile as string,
    projects: (b.projects as MemoryBundle['projects']).map(({ project: p, events }) => ({
      project: { id: p.id, name: p.name, status: p.status, created: p.created, updated: p.updated },
      events: events.map(e => ({ id: e.id, projectId: p.id, kind: e.kind, text: e.text, at: e.at, ...(e.resolved ? { resolved: true } : {}) })),
    })),
  };
}

export type ImportPlan = {
  personal: PreferenceMemory[];       // new keys only; an existing key keeps this computer's value
  personalKept: number;
  profileFields: { field: WorkingMemoryField; value: string }[]; // profile values not already on this computer
  projects: { project: Project; events: ProjectEvent[]; isNew: boolean }[];
  summary: string;
};

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export function planImport(b: MemoryBundle, current: { personal: PreferenceMemory[]; profile: string; projectIds: Set<string>; eventIds: Set<string> }, personalMax = 50): ImportPlan {
  const have = new Set(current.personal.map(m => norm(m.key)));
  const room = Math.max(0, personalMax - current.personal.length);
  const fresh = b.personal.filter(m => !have.has(norm(m.key)));
  const personal = fresh.slice(0, room);
  const mine = profileValues(current.profile);
  const profileFields = profileValues(b.profile).filter(({ field, value }) => !(mine.get(field) ?? '').split(/\s*;\s*/).map(norm).includes(norm(value)) && norm(mine.get(field) ?? '') !== norm(value));
  const projects = b.projects.map(({ project, events }) => ({ project, isNew: !current.projectIds.has(project.id), events: events.filter(e => !current.eventIds.has(e.id)) }))
    .filter(x => x.isNew || x.events.length);
  const events = projects.reduce((n, p) => n + p.events.length, 0);
  const lines = [
    `Fakta yang kamu minta diingat: ${personal.length} baru` + (b.personal.length - fresh.length ? `, ${b.personal.length - fresh.length} sudah ada (tidak ditimpa)` : '') + (fresh.length > personal.length ? `, ${fresh.length - personal.length} dilewati karena batas 50` : ''),
    `Profil: ${profileFields.length} isian baru`,
    `Proyek: ${projects.filter(p => p.isNew).length} baru, ${events} catatan proyek baru`,
  ];
  return { personal, personalKept: b.personal.length - personal.length, profileFields, projects, summary: lines.join('\n') };
}

/** Field → value pairs of a profile ("- **Nama**: Bara"); list fields are split on ";". */
export function profileValues(profile: string): Map<WorkingMemoryField, string> & { filter: (f: (x: { field: WorkingMemoryField; value: string }) => boolean) => { field: WorkingMemoryField; value: string }[] } {
  const map = new Map<WorkingMemoryField, string>();
  for (const l of profile.split('\n')) {
    const m = /^\s*[-*]\s*\*\*([^*]+)\*\*\s*:\s*(.+)$/.exec(l);
    if (m && (WORKING_MEMORY_FIELDS as readonly string[]).includes(m[1].trim()) && m[2].trim()) map.set(m[1].trim() as WorkingMemoryField, m[2].trim());
  }
  return Object.assign(map, {
    filter(f: (x: { field: WorkingMemoryField; value: string }) => boolean) {
      const out: { field: WorkingMemoryField; value: string }[] = [];
      for (const [field, v] of map) for (const value of v.split(/\s*;\s*/).filter(Boolean)) if (f({ field, value })) out.push({ field, value });
      return out;
    },
  });
}

/** Adds imported values with the same rules as a fact the owner states: single fields keep this computer's value. */
export function mergeProfile(current: string, fields: { field: WorkingMemoryField; value: string }[]): string {
  let p = current;
  const mine = profileValues(current);
  for (const { field, value } of fields) {
    if (!['Minat', 'Tujuan', 'Acara penting', 'Fakta', 'Proyek'].includes(field) && mine.get(field)) continue;
    p = mergeField(p, field, value);
  }
  return p;
}
