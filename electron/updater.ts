// ABUD's own updater: reads the public GitHub Releases of the ABUD repository, picks the installer for
// this computer, downloads it into the data folder and checks it against the release's SHA256SUMS file.
// Nothing is installed without the owner pressing Install, and a file without a published checksum is refused.
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const RELEASES_URL = 'https://api.github.com/repos/timeless280602-star/abud-os/releases?per_page=15';
export const UPDATE_DIR = 'updates';
const MAX_DOWNLOAD = 1.5 * 1024 ** 3;

export type ReleaseAsset = { name: string; browser_download_url: string; size: number };
export type Release = { tag_name: string; name?: string | null; draft: boolean; prerelease: boolean; published_at?: string | null; body?: string | null; html_url?: string; assets: ReleaseAsset[] };
export type Target = { platform: NodeJS.Platform; arch: string; darwinMajor?: number };
export type UpdateFile = { kind: 'patch' | 'full'; name: string; url: string; bytes: number; sha256: string };
export type UpdateCheck =
  | { status: 'none'; current: string; message: string }
  | { status: 'current'; current: string; latest: string; message: string }
  | { status: 'available'; current: string; latest: string; notes: string; page?: string; files: UpdateFile[]; message: string }
  | { status: 'unsupported'; current: string; latest: string; page?: string; message: string };

type Semver = { major: number; minor: number; patch: number; pre: (string | number)[] };
export function parseVersion(v: string): Semver | undefined {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(v.trim());
  if (!m) return undefined;
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? +p : p)) : [] };
}
/** Semantic-version order: 1.0.0-rc.3 < 1.0.0-rc.10 < 1.0.0 < 1.0.1. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (const k of ['major', 'minor', 'patch'] as const) if (x[k] !== y[k]) return x[k] - y[k];
  if (!x.pre.length || !y.pre.length) return (y.pre.length ? 1 : 0) - (x.pre.length ? 1 : 0);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    if (typeof p === 'number' && typeof q === 'number') return p - q;
    if (typeof p === 'number') return -1;
    if (typeof q === 'number') return 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/** Installer names this computer can use, small patch first. macOS 12 and older get the legacy Intel build. */
export function wantedAssets(t: Target): { kind: 'patch' | 'full'; pattern: RegExp }[] {
  if (t.platform === 'win32' && t.arch === 'x64')
    return [{ kind: 'patch', pattern: /^ABUD-OS-Patch-Windows-x64\.exe$/ }, { kind: 'full', pattern: /^ABUD-OS-Setup-x64\.exe$/ }];
  if (t.platform === 'darwin') {
    const legacy = t.arch === 'x64' && (t.darwinMajor ?? 99) < 22;
    const full = legacy ? /^ABUD-OS-macOS-Intel-x64-macOS12\.dmg$/ : t.arch === 'arm64' ? /^ABUD-OS-macOS-AppleSilicon-arm64\.dmg$/ : /^ABUD-OS-macOS-Intel-x64\.dmg$/;
    return [{ kind: 'patch', pattern: /^ABUD-OS-Patch-macOS\.dmg$/ }, { kind: 'full', pattern: full }];
  }
  return [];
}

/** Parses `sha256sum`/`shasum -a 256`/PowerShell lines: "<64 hex>  <name>" (a leading * marks binary mode). */
export function parseChecksums(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line.replace(/^﻿/, ''));
    if (m) out.set(m[2].split(/[\\/]/).pop()!, m[1].toLowerCase());
  }
  return out;
}

type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string>; body: ReadableStream<Uint8Array> | null }>;
const headers = { 'User-Agent': 'ABUD-OS-Updater', Accept: 'application/vnd.github+json' };

export function newestRelease(releases: Release[], includePrerelease: boolean): Release | undefined {
  return releases
    .filter((r) => !r.draft && (includePrerelease || !r.prerelease) && parseVersion(r.tag_name))
    .sort((a, b) => compareVersions(b.tag_name, a.tag_name))[0];
}

export async function checkForUpdate(current: string, target: Target, fetcher: Fetch, signal?: AbortSignal): Promise<UpdateCheck> {
  const res = await fetcher(RELEASES_URL, { headers, signal });
  if (res.status === 404) return { status: 'none', current, message: 'Repositori rilis ABUD tidak ditemukan.' };
  if (res.status === 403 || res.status === 429) throw Error('GitHub membatasi pengecekan update untuk sementara. Coba lagi nanti.');
  if (!res.ok) throw Error('Cek update gagal (HTTP ' + res.status + ').');
  const list = (await res.json()) as Release[];
  // A release candidate build follows release candidates; a stable build follows stable releases only.
  const latest = newestRelease(Array.isArray(list) ? list : [], (parseVersion(current)?.pre.length ?? 0) > 0);
  if (!latest) return { status: 'none', current, message: 'Belum ada rilis ABUD yang diterbitkan di GitHub.' };
  const version = latest.tag_name.replace(/^v/, '');
  if (compareVersions(version, current) <= 0) return { status: 'current', current, latest: version, message: 'ABUD sudah versi terbaru (' + current + ').' };
  const sums = new Map<string, string>();
  for (const a of latest.assets.filter((a) => /^SHA256SUMS.*\.txt$/i.test(a.name))) {
    const r = await fetcher(a.browser_download_url, { headers: { 'User-Agent': headers['User-Agent'] }, signal });
    if (r.ok) for (const [k, v] of parseChecksums(await r.text())) sums.set(k, v);
  }
  const files: UpdateFile[] = [];
  for (const want of wantedAssets(target)) {
    const asset = latest.assets.find((a) => want.pattern.test(a.name));
    const sha256 = asset && sums.get(asset.name);
    if (asset && sha256) files.push({ kind: want.kind, name: asset.name, url: asset.browser_download_url, bytes: asset.size, sha256 });
  }
  if (!files.length)
    return { status: 'unsupported', current, latest: version, page: latest.html_url, message: 'Versi ' + version + ' tersedia, tetapi belum ada file untuk komputer ini yang punya checksum SHA-256. Unduh manual dari halaman rilis.' };
  return { status: 'available', current, latest: version, notes: (latest.body ?? '').slice(0, 4000), page: latest.html_url, files, message: 'Versi ' + version + ' tersedia.' };
}

/** Streams the file into dataRoot/updates and keeps it only when its SHA-256 matches the published one. */
export async function downloadUpdate(root: string, file: UpdateFile, fetcher: Fetch, signal?: AbortSignal, progress?: (done: number, total: number) => void): Promise<string> {
  if (!/^[\w.-]+$/.test(file.name)) throw Error('Nama file update tidak valid.');
  if (!/^https:\/\/github\.com\/timeless280602-star\/abud-os\/releases\/download\//.test(file.url)) throw Error('Alamat unduhan update tidak dikenal.');
  if (!/^[0-9a-f]{64}$/.test(file.sha256)) throw Error('Checksum update tidak valid.');
  const dir = join(root, UPDATE_DIR), dest = join(dir, file.name), part = dest + '.part';
  mkdirSync(dir, { recursive: true });
  if (existsSync(dest) && createHash('sha256').update(readFileSync(dest)).digest('hex') === file.sha256) return dest;
  const res = await fetcher(file.url, { headers: { 'User-Agent': headers['User-Agent'] }, signal });
  if (!res.ok || !res.body) throw Error('Unduhan update gagal (HTTP ' + res.status + ').');
  const hash = createHash('sha256'), out = createWriteStream(part, { mode: 0o600 });
  let done = 0;
  try {
    const reader = res.body.getReader();
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      done += value.byteLength;
      if (done > MAX_DOWNLOAD) throw Error('File update terlalu besar.');
      hash.update(value);
      if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()));
      progress?.(done, file.bytes);
    }
    await new Promise<void>((resolve, reject) => out.end((e?: Error | null) => (e ? reject(e) : resolve())));
  } catch (e) {
    out.destroy();
    rmSync(part, { force: true });
    throw e;
  }
  const got = hash.digest('hex');
  if (got !== file.sha256) {
    rmSync(part, { force: true });
    throw Error('Checksum SHA-256 file update tidak cocok. File dibuang dan tidak dipasang.');
  }
  renameSync(part, dest);
  return dest;
}

/** Re-checks a downloaded file right before it is opened. */
export function verifyDownloaded(path: string, sha256: string): boolean {
  return existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex') === sha256;
}
