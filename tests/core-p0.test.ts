// ABUD CORE P0: voice status, document health, rotating backup + restore, checked updater.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProviderError } from '../electron/providers';
import { activeVoiceEngine, fishFailureReason, VoiceStatus, FREE_FISH_UNTIL } from '../electron/voice-status';
import { localRequirements, documentExtras, documentReadCheck } from '../electron/skill-bootstrap';
import { createBackup, listBackups, restoreBackup, verifyBackup, backupOnVersionChange, backupCandidates, KEEP_BACKUPS, BACKUP_DIR } from '../electron/backup';
import { compareVersions, newestRelease, wantedAssets, parseChecksums, checkForUpdate, downloadUpdate, verifyDownloaded, RELEASES_URL, type Release } from '../electron/updater';

const tmp = () => mkdtempSync(join(tmpdir(), 'abud-p0-'));

describe('voice status', () => {
  it('names the engine that will speak and never marks the free model as paid', () => {
    expect(activeVoiceEngine({ fishFreeVoice: false, fishVoiceProfile: 'free' }, 'darwin')).toMatchObject({ kind: 'local', model: 'say', paid: false });
    expect(activeVoiceEngine({ fishFreeVoice: false, fishVoiceProfile: 'free' }, 'win32').model).toBe('sapi');
    expect(activeVoiceEngine({ fishFreeVoice: true, fishVoiceProfile: 'free' }, 'win32')).toMatchObject({ kind: 'fish', model: 's2.1-pro-free', paid: false });
    expect(activeVoiceEngine({ fishFreeVoice: true, fishVoiceProfile: 'original' }, 'win32')).toMatchObject({ model: 'drama-3', paid: true });
  });
  it('turns Fish 402/404 into a clear reason that says no automatic switch', () => {
    const free = activeVoiceEngine({ fishFreeVoice: true, fishVoiceProfile: 'free' }, 'win32');
    const paid = activeVoiceEngine({ fishFreeVoice: true, fishVoiceProfile: 'original' }, 'win32');
    const r402 = fishFailureReason(new ProviderError(402, 'Fish'), free, FREE_FISH_UNTIL + 1000);
    expect(r402).toMatch(/pembayaran.*berakhir 30 Nov 2026/);
    expect(r402).toMatch(/tidak beralih ke model lain secara otomatis/);
    expect(fishFailureReason(new ProviderError(402, 'Fish'), paid)).toMatch(/Kredit Fish Audio untuk Drama 3/);
    expect(fishFailureReason(new ProviderError(404, 'Fish'), free)).toMatch(/s2\.1-pro-free tidak diterima/);
    expect(fishFailureReason(new ProviderError(401, 'Fish'), free)).toMatch(/API key/);
    for (const s of [400, 401, 402, 403, 404, 422, 429, 500]) expect(fishFailureReason(new ProviderError(s, 'Fish'), free)).not.toMatch(/drama-3|beralih ke Original/);
  });
  it('remembers the last outcome and warns near the free deadline', () => {
    let now = Date.parse('2026-11-20T00:00:00Z');
    const v = new VoiceStatus(() => now);
    const p = { fishFreeVoice: true, fishVoiceProfile: 'free' as const };
    expect(v.view(p, 'win32').warning).toBe('');
    now = Date.parse('2026-11-29T00:00:00Z');
    expect(v.view(p, 'win32').warning).toMatch(/gratis hanya sampai 30 Nov 2026/);
    now = FREE_FISH_UNTIL + 1;
    expect(v.view(p, 'win32').warning).toMatch(/berakhir/);
    expect(v.view({ ...p, fishVoiceProfile: 'original' }, 'win32').warning).toBe('');
    v.fail(activeVoiceEngine(p, 'win32'), 120, 'x');
    expect(v.view(p, 'win32').last).toMatchObject({ ok: false, reason: 'x' });
    v.ok(activeVoiceEngine(p, 'win32'), 90);
    expect(v.view(p, 'win32').last).toMatchObject({ ok: true, ms: 90 });
  });
});

describe('document health', () => {
  it('installs the markitdown readers explicitly and the read check builds and reads a real .docx', () => {
    for (const x of ['mammoth', 'pdfminer.six', 'pandas', 'xlrd', 'markitdown', 'python-docx']) expect(localRequirements).toContain(x);
    expect(documentExtras).toContain('mammoth');
    expect(documentReadCheck).toMatch(/Document\(\)[\s\S]*MarkItDown\(\)\.convert/);
    expect(documentReadCheck).toMatch(/print\("ready" if/);
  });
});

describe('rotating backup', () => {
  const seed = (root: string) => {
    writeFileSync(join(root, 'abud-data.json'), '{"version":1,"a":1}');
    writeFileSync(join(root, 'personal-memory.bin'), Buffer.from([1, 2, 3]));
    mkdirSync(join(root, 'workflow-runs'), { recursive: true });
    writeFileSync(join(root, 'workflow-runs', 'r1.json'), '{}');
    for (const d of ['Cache', 'skill-runtime', 'Local Storage']) { mkdirSync(join(root, d), { recursive: true }); writeFileSync(join(root, d, 'x'), 'cache'); }
    writeFileSync(join(root, 'SingletonLock'), '');
    writeFileSync(join(root, 'abud-data.json.tmp'), 'half');
  };
  it('copies owner data only, with checksums, and keeps the newest five', () => {
    const root = tmp(); seed(root);
    expect(backupCandidates(root).files).toEqual(['abud-data.json', 'personal-memory.bin', 'workflow-runs/r1.json']);
    for (let i = 0; i < KEEP_BACKUPS + 2; i++) createBackup(root, 'manual', '1.0.0', new Date(Date.UTC(2026, 10, 29, 10, i)));
    const all = listBackups(root);
    expect(all).toHaveLength(KEEP_BACKUPS);
    expect(all[0].createdAt > all[4].createdAt).toBe(true);
    expect(all[0].files.find((f) => f.path === 'abud-data.json')!.sha256).toBe(createHash('sha256').update('{"version":1,"a":1}').digest('hex'));
    expect(verifyBackup(root, all[0].id).ok).toBe(true);
    expect(readdirSync(join(root, BACKUP_DIR)).some((n) => n.endsWith('.partial'))).toBe(false);
  });
  it('two backups in the same second get distinct ids', () => {
    const root = tmp(); seed(root); const at = new Date(Date.UTC(2026, 10, 29));
    expect(createBackup(root, 'manual', '1', at).id).not.toBe(createBackup(root, 'manual', '1', at).id);
  });
  it('restore puts the files back after saving the current ones, and refuses a damaged backup', () => {
    const root = tmp(); seed(root);
    const b = createBackup(root, 'manual', '1.0.0', new Date(Date.UTC(2026, 10, 29, 1)));
    writeFileSync(join(root, 'abud-data.json'), 'CORRUPT');
    const r = restoreBackup(root, b.id, '1.0.0', new Date(Date.UTC(2026, 10, 29, 2)));
    expect(readFileSync(join(root, 'abud-data.json'), 'utf8')).toBe('{"version":1,"a":1}');
    expect(r.restored).toBe(3);
    const safety = listBackups(root).find((m) => m.id === r.safety)!;
    expect(readFileSync(join(root, BACKUP_DIR, safety.id, 'data', 'abud-data.json'), 'utf8')).toBe('CORRUPT');
    writeFileSync(join(root, BACKUP_DIR, b.id, 'data', 'abud-data.json'), 'tampered');
    expect(() => restoreBackup(root, b.id, '1.0.0')).toThrow(/tidak utuh/);
  });
  it('restoring the oldest of five backups does not prune it away first', () => {
    const root = tmp(); seed(root);
    for (let i = 0; i < KEEP_BACKUPS; i++) createBackup(root, 'manual', '1', new Date(Date.UTC(2026, 10, 1, i)));
    const oldest = listBackups(root).at(-1)!;
    expect(() => restoreBackup(root, oldest.id, '1', new Date(Date.UTC(2026, 10, 2)))).not.toThrow();
  });
  it('rejects a manifest path that leaves the data folder', () => {
    const root = tmp(); seed(root);
    const b = createBackup(root, 'manual', '1', new Date(Date.UTC(2026, 10, 3)));
    const mf = join(root, BACKUP_DIR, b.id, 'manifest.json');
    const m = JSON.parse(readFileSync(mf, 'utf8'));
    mkdirSync(join(root, BACKUP_DIR, b.id, 'data', '..', 'x'), { recursive: true });
    writeFileSync(join(root, BACKUP_DIR, b.id, 'evil'), 'e');
    m.files.push({ path: '../evil', bytes: 1, sha256: createHash('sha256').update('e').digest('hex') });
    writeFileSync(mf, JSON.stringify(m));
    expect(() => restoreBackup(root, b.id, '1')).toThrow(/tidak valid/);
    expect(existsSync(join(root, '..', 'evil'))).toBe(false);
  });
  it('backs up once per version change and not on a fresh install', () => {
    const fresh = tmp();
    expect(backupOnVersionChange(fresh, '1.0.0')).toBeUndefined();
    const root = tmp(); seed(root);
    expect(backupOnVersionChange(root, '1.0.0')?.reason).toBe('version-1-0-0');
    expect(backupOnVersionChange(root, '1.0.0')).toBeUndefined();
    expect(backupOnVersionChange(root, '1.1.0')?.appVersion).toBe('1.0.0');
    rmSync(root, { recursive: true, force: true });
  });
});

describe('checked updater', () => {
  it('orders versions semantically, release candidates before the release', () => {
    expect(compareVersions('1.0.0-rc.10', '1.0.0-rc.3')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0-rc.3')).toBeGreaterThan(0);
    expect(compareVersions('v1.0.1', '1.0.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
  });
  it('picks the installer for each computer, small patch first, legacy build for macOS 12', () => {
    const names = (t: Parameters<typeof wantedAssets>[0]) => wantedAssets(t).map((w) => w.pattern.source);
    expect(names({ platform: 'win32', arch: 'x64' })[0]).toMatch(/Patch-Windows/);
    expect(names({ platform: 'darwin', arch: 'x64', darwinMajor: 21 })[1]).toMatch(/macOS12/);
    expect(names({ platform: 'darwin', arch: 'x64', darwinMajor: 23 })[1]).toMatch(/Intel-x64\\\.dmg/);
    expect(names({ platform: 'darwin', arch: 'arm64', darwinMajor: 24 })[1]).toMatch(/AppleSilicon/);
    expect(wantedAssets({ platform: 'linux', arch: 'x64' })).toEqual([]);
  });
  it('reads sha256sum, shasum and PowerShell checksum lines', () => {
    const h = 'a'.repeat(64);
    const m = parseChecksums(`﻿${h}  ABUD-OS-Setup-x64.exe\r\n${'B'.repeat(64)} *release/ABUD-OS-macOS-Intel-x64.dmg\nnoise`);
    expect(m.get('ABUD-OS-Setup-x64.exe')).toBe(h);
    expect(m.get('ABUD-OS-macOS-Intel-x64.dmg')).toBe('b'.repeat(64));
  });
  const rel = (tag: string, extra: Partial<Release> = {}): Release => ({ tag_name: tag, draft: false, prerelease: false, assets: [], ...extra });
  it('skips drafts, and a stable build ignores pre-releases', () => {
    const list = [rel('v1.2.0', { draft: true }), rel('v1.1.0-rc.1', { prerelease: true }), rel('v1.0.5')];
    expect(newestRelease(list, false)?.tag_name).toBe('v1.0.5');
    expect(newestRelease(list, true)?.tag_name).toBe('v1.1.0-rc.1');
  });
  const body = (bytes: Buffer) => new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(bytes)); c.close(); } });
  const fake = (routes: Record<string, { status?: number; json?: unknown; text?: string; bytes?: Buffer }>) => async (url: string) => {
    const r = routes[url];
    if (!r) return { ok: false, status: 404, json: async () => ({}), text: async () => '', body: null };
    const status = r.status ?? 200;
    return { ok: status < 300, status, json: async () => r.json, text: async () => r.text ?? '', body: r.bytes ? body(r.bytes) : null };
  };
  const base = 'https://github.com/timeless280602-star/abud-os/releases/download/v1.0.0/';
  it('reports no release, current, and refuses files without a published checksum', async () => {
    expect((await checkForUpdate('1.0.0-rc.3', { platform: 'win32', arch: 'x64' }, fake({ [RELEASES_URL]: { json: [] } }))).status).toBe('none');
    expect((await checkForUpdate('1.0.0', { platform: 'win32', arch: 'x64' }, fake({ [RELEASES_URL]: { json: [rel('v1.0.0')] } }))).status).toBe('current');
    const noSums = await checkForUpdate('1.0.0-rc.3', { platform: 'win32', arch: 'x64' }, fake({ [RELEASES_URL]: { json: [rel('v1.0.0', { assets: [{ name: 'ABUD-OS-Setup-x64.exe', browser_download_url: base + 'ABUD-OS-Setup-x64.exe', size: 9 }] })] } }));
    expect(noSums.status).toBe('unsupported');
    await expect(checkForUpdate('1', { platform: 'win32', arch: 'x64' }, fake({ [RELEASES_URL]: { status: 403 } }))).rejects.toThrow(/membatasi/);
  });
  it('downloads, verifies SHA-256 and throws away a file that does not match', async () => {
    const exe = Buffer.from('MZ fake installer');
    const sha = createHash('sha256').update(exe).digest('hex');
    const routes = {
      [RELEASES_URL]: { json: [rel('v1.0.0', { assets: [
        { name: 'ABUD-OS-Setup-x64.exe', browser_download_url: base + 'ABUD-OS-Setup-x64.exe', size: exe.length },
        { name: 'SHA256SUMS-Windows.txt', browser_download_url: base + 'SHA256SUMS-Windows.txt', size: 90 },
      ] })] },
      [base + 'SHA256SUMS-Windows.txt']: { text: `${sha}  ABUD-OS-Setup-x64.exe\n` },
      [base + 'ABUD-OS-Setup-x64.exe']: { bytes: exe },
    };
    const c = await checkForUpdate('1.0.0-rc.3', { platform: 'win32', arch: 'x64' }, fake(routes));
    expect(c.status).toBe('available');
    if (c.status !== 'available') return;
    expect(c.files).toEqual([{ kind: 'full', name: 'ABUD-OS-Setup-x64.exe', url: base + 'ABUD-OS-Setup-x64.exe', bytes: exe.length, sha256: sha }]);
    const root = tmp();
    const path = await downloadUpdate(root, c.files[0], fake(routes));
    expect(verifyDownloaded(path, sha)).toBe(true);
    const bad = { ...c.files[0], name: 'other.exe', sha256: 'f'.repeat(64) };
    await expect(downloadUpdate(root, bad, fake(routes))).rejects.toThrow(/tidak cocok/);
    expect(existsSync(join(root, 'updates', 'other.exe'))).toBe(false);
    expect(existsSync(join(root, 'updates', 'other.exe.part'))).toBe(false);
    await expect(downloadUpdate(root, { ...c.files[0], url: 'https://evil.example/x.exe' }, fake(routes))).rejects.toThrow(/tidak dikenal/);
  });
});
