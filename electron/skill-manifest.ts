import { capabilities, type Capability } from './platform';

/**
 * Skills manifest v2 (roadmap P2.5). A skill says where it can run (os, arch), which ABUD version it
 * needs, and, for bundled recipes, which OS capabilities its tools use. `health` turns that into one
 * honest status for the owner: ready, needs a setting, needs a macOS permission, or not on this OS.
 * "ready" means the code path and settings are there, not that a run was verified.
 */
export type OsName = 'windows' | 'macos' | 'linux';
export type Arch = 'x64' | 'arm64';
export interface Manifest { version?: string; os?: OsName[]; arch?: Arch[]; minAbud?: string }
export type HealthStatus = 'siap' | 'butuh-pengaturan' | 'butuh-izin-macos' | 'tidak-didukung' | 'diblokir';
export interface Health { status: HealthStatus; issues: string[] }

const OS_ALIAS: Record<string, OsName> = { windows: 'windows', win: 'windows', win32: 'windows', macos: 'macos', mac: 'macos', darwin: 'macos', osx: 'macos', linux: 'linux' };
const ARCH_ALIAS: Record<string, Arch> = { x64: 'x64', amd64: 'x64', 'x86_64': 'x64', intel: 'x64', arm64: 'arm64', aarch64: 'arm64', 'apple-silicon': 'arm64' };
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9a-z.]+)?$/i;
export const osName = (p: NodeJS.Platform): OsName | undefined => (p === 'win32' ? 'windows' : p === 'darwin' ? 'macos' : p === 'linux' ? 'linux' : undefined);
const OS_LABEL: Record<OsName, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

/** Parses the optional v2 frontmatter fields. Unknown values are an error, never silently ignored. */
export function parseManifest(meta: ReadonlyMap<string, string>): Manifest {
  const out: Manifest = {};
  const list = (key: string, alias: Record<string, string>) => {
    const raw = meta.get(key); if (raw === undefined) return undefined;
    const items = raw.replace(/^\[|\]$/g, '').split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!items.length || items.length > 3 || items.some((x) => !Object.hasOwn(alias, x))) throw Error(`Nilai ${key} tidak dikenal: ${raw}. Pakai ${[...new Set(Object.values(alias))].join(', ')}.`);
    return [...new Set(items.map((x) => alias[x]))];
  };
  const os = list('os', OS_ALIAS) as OsName[] | undefined; if (os) out.os = os;
  const arch = list('arch', ARCH_ALIAS) as Arch[] | undefined; if (arch) out.arch = arch;
  for (const [key, field] of [['version', 'version'], ['min-abud', 'minAbud']] as const) {
    const v = meta.get(key); if (v === undefined) continue;
    if (!SEMVER.test(v) || v.length > 40) throw Error(`${key} harus versi seperti 1.2.0.`);
    out[field] = v;
  }
  return out;
}
/** Semver order, enough for ABUD versions (pre-release sorts before its release). */
export function compareVersions(a: string, b: string): number {
  const [ma, pa = ''] = a.split('-', 2), [mb, pb = ''] = b.split('-', 2);
  const x = ma.split('.').map(Number), y = mb.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  if (pa === pb) return 0; if (!pa) return 1; if (!pb) return -1;
  const sa = pa.split('.'), sb = pb.split('.');
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
    if (sa[i] === undefined) return -1; if (sb[i] === undefined) return 1;
    const na = Number(sa[i]), nb = Number(sb[i]);
    const c = Number.isFinite(na) && Number.isFinite(nb) ? na - nb : sa[i].localeCompare(sb[i]);
    if (c) return c;
  }
  return 0;
}

export interface Runtime { platform: NodeJS.Platform; arch: string; abudVersion: string }
/** Health of an imported (text-only) skill: OS, architecture, ABUD version and the Skill Guardian verdict. */
export function importedHealth(m: Manifest | undefined, rt: Runtime, blocked = false): Health {
  const issues: string[] = [];
  if (blocked) return { status: 'diblokir', issues: ['Skill Guardian memblokir panduan ini.'] };
  const os = osName(rt.platform), arch = ARCH_ALIAS[rt.arch];
  if (m?.os && (!os || !m.os.includes(os))) issues.push(`Hanya untuk ${m.os.map((o) => OS_LABEL[o]).join(' / ')}.`);
  if (m?.arch && (!arch || !m.arch.includes(arch))) issues.push(`Hanya untuk prosesor ${m.arch.join(' / ')} (perangkat ini ${rt.arch}).`);
  if (m?.minAbud && compareVersions(rt.abudVersion, m.minAbud) < 0) issues.push(`Butuh ABUD ${m.minAbud} atau lebih baru (terpasang ${rt.abudVersion}).`);
  return { status: issues.length ? 'tidak-didukung' : 'siap', issues };
}

/** OS capability each bundled tool relies on. Tools not listed are plain local code on every OS. */
export const TOOL_CAPABILITY: Readonly<Record<string, Capability>> = {
  window_list: 'windowControl', window_find: 'windowControl', window_inspect: 'windowControl', window_focus: 'windowControl', window_click: 'windowControl',
  type_text: 'typing', inspect_screen: 'visionAnalysis', capture_screenshot: 'screenCapture', read_screen_text: 'screenOcr',
};
const MAC_PERMISSION_LABEL: Record<string, string> = { accessibility: 'Aksesibilitas', screen: 'Perekaman Layar', microphone: 'Mikrofon', automation: 'Otomatisasi' };

/**
 * Health of a bundled recipe on this OS. `enabled` says whether the owner's settings allow the tool;
 * `granted` (optional) says whether a macOS permission is already given.
 */
export function recipeHealth(tools: readonly string[], platform: NodeJS.Platform, enabled: (tool: string) => boolean, granted?: (permission: string) => boolean): Health {
  const table = capabilities(platform), unsupported: string[] = [], off: string[] = [], perms = new Set<string>();
  for (const t of tools) {
    const cap = TOOL_CAPABILITY[t];
    const s = cap ? table[cap] : undefined;
    if (s && !s.available) { unsupported.push(`${t}: ${s.note}`); continue; }
    if (!enabled(t)) off.push(t);
    if (s?.permission && granted && !granted(s.permission)) perms.add(s.permission);
  }
  if (unsupported.length) return { status: 'tidak-didukung', issues: unsupported };
  if (off.length) return { status: 'butuh-pengaturan', issues: [`Nyalakan di Pengaturan: ${off.join(', ')}.`] };
  if (perms.size) return { status: 'butuh-izin-macos', issues: [`Beri izin macOS: ${[...perms].map((p) => MAC_PERMISSION_LABEL[p] ?? p).join(', ')} (Pengaturan → Izin macOS).`] };
  return { status: 'siap', issues: [] };
}
export const HEALTH_LABEL: Record<HealthStatus, string> = { siap: 'Siap', 'butuh-pengaturan': 'Perlu pengaturan', 'butuh-izin-macos': 'Perlu izin macOS', 'tidak-didukung': 'Tidak didukung di perangkat ini', diblokir: 'Diblokir Guardian' };
