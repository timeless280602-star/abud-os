import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareVersions, importedHealth, parseManifest, recipeHealth } from '../electron/skill-manifest';
import { parseSkill, SkillLibrary } from '../electron/skill-import';
import { makePack, parsePack } from '../shared/skill-gallery';

const md = (extra: string) => `---\nname: catatan-mac\ndescription: Panduan menulis catatan.\nlicense: MIT\n${extra}---\nTulis catatan rapi.`;
const mac = { platform: 'darwin' as const, arch: 'x64', abudVersion: '1.0.0-rc.6' };
const win = { platform: 'win32' as const, arch: 'x64', abudVersion: '1.0.0-rc.6' };

describe('skills manifest v2', () => {
  it('parses os, arch, version and min-abud with aliases', () => {
    const s = parseSkill(md('version: 1.2.0\nos: mac, windows\narch: intel\nmin-abud: 1.0.0-rc.5\n'));
    expect(s.manifest).toEqual({ version: '1.2.0', os: ['macos', 'windows'], arch: ['x64'], minAbud: '1.0.0-rc.5' });
  });
  it('a v1 SKILL.md stays valid and has no manifest', () => {
    expect(parseSkill(md('')).manifest).toBeUndefined();
  });
  it('refuses unknown values instead of ignoring them', () => {
    expect(() => parseSkill(md('os: amiga\n'))).toThrow(/os tidak dikenal/);
    expect(() => parseSkill(md('version: latest\n'))).toThrow(/versi/);
    expect(() => parseManifest(new Map([['arch', 'x64, arm64, x64, arm64']]))).toThrow();
  });
  it('compares ABUD versions including release candidates', () => {
    expect(compareVersions('1.0.0-rc.6', '1.0.0-rc.5')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0-rc.10', '1.0.0-rc.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0-rc.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.9.9', '1.0.0-rc.1')).toBeLessThan(0);
  });
  it('health: OS, architecture and version each give a clear reason', () => {
    expect(importedHealth({ os: ['macos'] }, mac).status).toBe('siap');
    expect(importedHealth({ os: ['macos'] }, win)).toEqual({ status: 'tidak-didukung', issues: ['Hanya untuk macOS.'] });
    expect(importedHealth({ arch: ['arm64'] }, mac).issues[0]).toMatch(/arm64.*x64/);
    expect(importedHealth({ minAbud: '1.1.0' }, mac).issues[0]).toMatch(/Butuh ABUD 1.1.0/);
    expect(importedHealth(undefined, mac, true).status).toBe('diblokir');
  });
  it('library stores the manifest, reports health and refuses /skill on the wrong OS', () => {
    const dir = mkdtempSync(join(tmpdir(), 'abud-manifest-'));
    const lib = new SkillLibrary(join(dir, 'skills.json'));
    lib.add(parseSkill(md('os: windows\n')));
    expect(lib.list()[0].manifest).toEqual({ os: ['windows'] });
    expect(lib.health(mac)[0].health.status).toBe('tidak-didukung');
    expect(() => lib.resolve('/skill catatan-mac rapikan ini', false, mac)).toThrow(/tidak bisa dipakai di perangkat ini: Hanya untuk Windows/);
    expect(lib.resolve('/skill catatan-mac rapikan ini', false, win)?.request).toBe('rapikan ini');
  });
  it('a tampered stored manifest is rejected', () => {
    const dir = mkdtempSync(join(tmpdir(), 'abud-manifest-'));
    const f = join(dir, 'skills.json');
    writeFileSync(f, JSON.stringify([{ name: 'x-y', description: 'd', license: 'MIT', guide: 'g', manifest: { os: ['amiga'] } }]));
    expect(() => new SkillLibrary(f).list()).toThrow();
    writeFileSync(f, JSON.stringify([{ name: 'x-y', description: 'd', license: 'MIT', guide: 'g', manifest: { os: 'windows\nname: evil' } }]));
    expect(() => new SkillLibrary(f).list()).toThrow();
  });
  it('skill packs carry the manifest through export and import', () => {
    const s = parseSkill(md('os: macos\nversion: 2.0.0\n'));
    const back = parsePack(JSON.parse(JSON.stringify(makePack([s]))));
    const dir = mkdtempSync(join(tmpdir(), 'abud-manifest-'));
    const lib = new SkillLibrary(join(dir, 'skills.json'));
    lib.add(back[0]);
    expect(lib.list()[0].manifest).toEqual({ os: ['macos'], version: '2.0.0' });
  });
  it('bundled recipe health: OS support, settings, macOS permission', () => {
    const all = () => true;
    expect(recipeHealth(['window_find'], 'linux', all).status).toBe('tidak-didukung');
    expect(recipeHealth(['window_find'], 'darwin', all, () => false).issues[0]).toMatch(/Aksesibilitas/);
    expect(recipeHealth(['window_find'], 'darwin', all, () => true).status).toBe('siap');
    expect(recipeHealth(['window_find'], 'win32', () => false)).toEqual({ status: 'butuh-pengaturan', issues: ['Nyalakan di Pengaturan: window_find.'] });
    expect(recipeHealth(['type_text'], 'darwin', all, () => false).issues[0]).toMatch(/Aksesibilitas/);
    expect(recipeHealth(['type_text'], 'darwin', all, () => true).status).toBe('siap');
    expect(recipeHealth(['create_note'], 'linux', all).status).toBe('siap');
  });
});
