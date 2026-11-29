/**
 * Installed applications, read from the Start Menu (Windows) or the Applications folders (macOS).
 * Used only with full device access. Opening goes through the OS shell with no arguments, and system
 * tools that change the machine (terminals, registry, uninstallers, disk tools) are never offered.
 */
import { readdirSync } from 'node:fs';
import { posix, win32 } from 'node:path';

export interface InstalledApp { name: string; target: string }

const RISKY = /\b(?:uninstall\w*|uninst|remove|setup|installer|command prompt|cmd|powershell|terminal|regedit|registry|diskpart|disk management|format|recovery|reset|windows tools|administrative tools|bash|shell|console|task scheduler|services|group policy|bitlocker)\b/i;

export function appRoots(platform: NodeJS.Platform, env: Record<string, string | undefined>, home: string): string[] {
  const { join } = platform === 'win32' ? win32 : posix;
  if (platform === 'win32') {
    const data = env.ProgramData ?? env.PROGRAMDATA, roaming = env.APPDATA;
    return [data && join(data, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), roaming && join(roaming, 'Microsoft', 'Windows', 'Start Menu', 'Programs')].filter((x): x is string => !!x);
  }
  if (platform === 'darwin') return ['/Applications', '/System/Applications', join(home, 'Applications')];
  return [];
}

export type DirPort = (dir: string) => { name: string; dir: boolean }[];
const fsPort: DirPort = (dir) => readdirSync(dir, { withFileTypes: true }).map((e) => ({ name: e.name, dir: e.isDirectory() }));

export function listApps(platform: NodeJS.Platform, roots: string[], port: DirPort = fsPort): InstalledApp[] {
  const { join, basename, extname } = platform === 'win32' ? win32 : posix;
  const out = new Map<string, InstalledApp>();
  const visit = (dir: string, depth: number) => {
    let entries: { name: string; dir: boolean }[];
    try { entries = port(dir); } catch { return; }
    for (const e of entries.slice(0, 2000)) {
      const full = join(dir, e.name);
      const isApp = platform === 'darwin' ? e.dir && e.name.endsWith('.app') : !e.dir && extname(e.name).toLowerCase() === '.lnk';
      if (isApp) {
        const name = basename(e.name, extname(e.name)).trim();
        if (name && !RISKY.test(name) && !out.has(name.toLowerCase())) out.set(name.toLowerCase(), { name, target: full });
      } else if (e.dir && depth < (platform === 'darwin' ? 1 : 3)) visit(full, depth + 1);
    }
  };
  for (const r of roots) visit(r, 0);
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Best installed app for a spoken name. Exact and prefix matches win; loose matches need most words to agree. */
export function matchApp(query: string, apps: InstalledApp[]): { app: InstalledApp; exact: boolean } | undefined {
  const q = norm(query);
  if (!q) return undefined;
  const scored = apps.map((app) => {
    const n = norm(app.name);
    if (n === q) return { app, s: 100 };
    if (n.startsWith(q + ' ') || n.startsWith(q)) return { app, s: 80 - Math.min(20, n.length - q.length) / 2 };
    const qw = q.split(' '), nw = new Set(n.split(' '));
    const hit = qw.filter((w) => nw.has(w)).length / qw.length;
    if (n.includes(q)) return { app, s: 60 };
    return { app, s: hit >= 0.75 ? 40 * hit : 0 };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.app.name.length - b.app.name.length);
  return scored[0] ? { app: scored[0].app, exact: scored[0].s >= 60 } : undefined;
}

export type AppOpenCommand = { kind: 'open'; name: string; explicit: boolean } | { kind: 'list'; filter?: string };
export function appOpenCommand(raw: string): AppOpenCommand | undefined {
  const t = raw.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i, '').replace(/[.!?]+$/, '').replace(/\s+(?:dong|ya|yah|aja|sih|deh|please)$/i, '');
  if (/^(?:daftar|list|tampilkan|lihat)\s+(?:semua\s+)?aplikasi(?:\s+(?:yang\s+)?(?:terinstal|terpasang|di (?:pc|laptop|komputer)(?: ini)?))?$|^aplikasi apa aja yang (?:terinstal|terpasang|ada)/i.test(t)) return { kind: 'list' };
  const explicit = /^(?:tolong\s+)?(?:buka(?:in|kan)?|jalankan|jalanin|open|launch|start)\s+(?:aplikasi|app|program)\s+(.{2,60})$/i.exec(t);
  if (explicit) return { kind: 'open', name: explicit[1].trim(), explicit: true };
  const loose = /^(?:tolong\s+)?(?:buka(?:in|kan)?|jalankan|jalanin|open|launch)\s+(.{2,40})$/i.exec(t);
  if (loose && !/^(?:file|dokumen|berkas|folder|link|url|https?:|www\.|situs|website|web|tab|google|youtube\b.*\b(?:di|pakai)\b)/i.test(loose[1])) return { kind: 'open', name: loose[1].trim(), explicit: false };
  return undefined;
}
