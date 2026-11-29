// Rotating local backups of the owner's data folder, taken before an update or a data migration.
// Files are copied as they are: encrypted files stay encrypted (their key lives in the OS keychain),
// nothing is uploaded anywhere, and a restore first sets the current files aside instead of deleting them.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const BACKUP_DIR = 'backups';
export const KEEP_BACKUPS = 5;
const MAX_FILE = 64 * 1024 * 1024;
// Caches, downloads and large runtimes are rebuilt or re-downloaded; they are not owner data.
// Chromium's own databases are held open while ABUD runs, so a copy of them could be torn; ABUD keeps nothing there it cannot rebuild.
const SKIP = new Set([BACKUP_DIR, 'updates', 'skill-runtime', 'skill-output', 'skill-helpers', 'models', 'Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Crashpad', 'blob_storage', 'Session Storage', 'Local Storage', 'IndexedDB', 'Service Worker', 'WebStorage', 'Network', 'shared_proto_db', 'Shared Dictionary', 'VideoDecodeStats', 'logs']);
const LOCKS = /^(?:SingletonLock|SingletonCookie|SingletonSocket|LOCK|lockfile|.*\.lock|.*\.tmp|.*\.abud-restore|.*-shm)$/i;

export type BackupFile = { path: string; bytes: number; sha256: string };
export type BackupManifest = { id: string; reason: string; appVersion: string; createdAt: string; files: BackupFile[]; skipped: string[] };

const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const safeReason = (r: string) => r.replace(/[^a-z0-9-]/gi, '-').slice(0, 30) || 'manual';

/** Owner data files under root (relative paths), skipping caches, backups and anything too large. */
export function backupCandidates(root: string): { files: string[]; skipped: string[] } {
  const files: string[] = [], skipped: string[] = [];
  const walk = (rel: string, depth: number) => {
    for (const name of readdirSync(join(root, rel))) {
      const r = rel ? rel + '/' + name : name, full = join(root, r);
      if (!rel && SKIP.has(name)) continue;
      if (LOCKS.test(name)) continue;
      let st; try { st = lstatSync(full); } catch { continue; }
      if (st.isSymbolicLink()) { skipped.push(r + ' (symlink)'); continue; }
      if (st.isDirectory()) { if (depth < 4) walk(r, depth + 1); else skipped.push(r + ' (terlalu dalam)'); continue; }
      if (!st.isFile()) continue;
      if (st.size > MAX_FILE) { skipped.push(r + ' (terlalu besar)'); continue; }
      files.push(r);
    }
  };
  if (existsSync(root)) walk('', 0);
  return { files: files.sort(), skipped };
}

export function listBackups(root: string): BackupManifest[] {
  const dir = join(root, BACKUP_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((id) => {
    try { const m = JSON.parse(readFileSync(join(dir, id, 'manifest.json'), 'utf8')) as BackupManifest; return m.id === id ? [m] : []; } catch { return []; }
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createBackup(root: string, reason: string, appVersion: string, now = new Date(), protect?: string): BackupManifest {
  const dir = join(root, BACKUP_DIR), base = now.toISOString().replace(/[-:]/g, '').replace(/\..+/, '') + '-' + safeReason(reason);
  let id = base;
  for (let n = 2; existsSync(join(dir, id)); n++) id = base + '-' + n;
  const target = join(dir, id), partial = target + '.partial';
  mkdirSync(partial, { recursive: true });
  const { files, skipped } = backupCandidates(root);
  const out: BackupFile[] = [];
  try {
    for (const rel of files) {
      const src = join(root, rel), dst = join(partial, 'data', rel);
      mkdirSync(join(dst, '..'), { recursive: true });
      copyFileSync(src, dst);
      const hash = sha(dst);
      out.push({ path: rel, bytes: statSync(dst).size, sha256: hash });
    }
    const manifest: BackupManifest = { id, reason: safeReason(reason), appVersion, createdAt: now.toISOString(), files: out, skipped };
    writeFileSync(join(partial, 'manifest.json'), JSON.stringify(manifest, null, 1), { mode: 0o600 });
    renameSync(partial, target);
    pruneBackups(root, KEEP_BACKUPS, protect);
    return manifest;
  } catch (e) {
    rmSync(partial, { recursive: true, force: true });
    throw e;
  }
}

/** Keeps the newest `keep` backups (plus `protect`, the one being restored). */
export function pruneBackups(root: string, keep = KEEP_BACKUPS, protect?: string) {
  const dir = join(root, BACKUP_DIR);
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) if (name.endsWith('.partial')) rmSync(join(dir, name), { recursive: true, force: true });
  for (const m of listBackups(root).slice(keep)) if (m.id !== protect) rmSync(join(dir, m.id), { recursive: true, force: true });
}

/** Checks every file of a backup against its manifest. */
export function verifyBackup(root: string, id: string): { ok: boolean; problems: string[] } {
  const m = listBackups(root).find((b) => b.id === id);
  if (!m) return { ok: false, problems: ['Backup tidak ditemukan.'] };
  const problems: string[] = [];
  for (const f of m.files) {
    const p = join(root, BACKUP_DIR, id, 'data', f.path);
    if (!existsSync(p)) problems.push(f.path + ' hilang');
    else if (sha(p) !== f.sha256) problems.push(f.path + ' berubah');
  }
  return { ok: !problems.length, problems };
}

/**
 * Puts a verified backup back. The files it replaces are first saved as a new backup ("before-restore"),
 * so a restore can itself be undone. Only files listed in the manifest are written.
 */
export function restoreBackup(root: string, id: string, appVersion: string, now = new Date()): { restored: number; safety: string } {
  const check = verifyBackup(root, id);
  if (!check.ok) throw Error('Backup tidak utuh: ' + check.problems.slice(0, 3).join(', '));
  const m = listBackups(root).find((b) => b.id === id)!;
  if (m.files.some((f) => f.path.split('/').some((part) => part === '..' || part === '' || part === '.') || f.path.split('/')[0] === BACKUP_DIR))
    throw Error('Path backup tidak valid.');
  const before = createBackup(root, 'before-restore', appVersion, now, id);
  for (const f of m.files) {
    const dst = join(root, f.path), tmp = dst + '.abud-restore';
    mkdirSync(join(dst, '..'), { recursive: true });
    copyFileSync(join(root, BACKUP_DIR, id, 'data', f.path), tmp);
    renameSync(tmp, dst);
  }
  return { restored: m.files.length, safety: before.id };
}

const VERSION_FILE = 'last-run-version.json';
/** Backs up once when the installed version differs from the one that last ran (update or downgrade). */
export function backupOnVersionChange(root: string, appVersion: string, now = new Date()): BackupManifest | undefined {
  const file = join(root, VERSION_FILE);
  let last: string | undefined;
  try { last = JSON.parse(readFileSync(file, 'utf8')).version; } catch { /* first run or unreadable */ }
  if (last === appVersion) return undefined;
  const hasData = existsSync(join(root, 'abud-data.json'));
  const manifest = hasData ? createBackup(root, 'version-' + appVersion.replace(/[^0-9a-z.-]/gi, ''), last ?? 'unknown', now) : undefined;
  mkdirSync(root, { recursive: true });
  writeFileSync(file, JSON.stringify({ version: appVersion, at: now.toISOString() }), { mode: 0o600 });
  return manifest;
}
