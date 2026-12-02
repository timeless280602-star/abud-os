// RC24: portable memory export/import (MEM-08) and memory tidy-up (MEM-09).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { sealBundle, openBundle, planImport, mergeProfile, passphraseProblem, validateBundle, MAGIC, type MemoryBundle } from '../electron/memory-transfer';
import { planTidy, tidyReport, dedupeProfile, topicWords } from '../electron/memory-tidy';
import { openMemoryCore } from '../electron/memory/core-db';

const day = 86400000;
const iso = (msAgo: number, now = Date.parse('2026-12-02T10:00:00Z')) => new Date(now - msAgo).toISOString();
const bundle = (over: Partial<MemoryBundle> = {}): MemoryBundle => ({
  format: 'abud-memory', version: 1, createdAt: iso(0), appVersion: '1.0.0-rc.24',
  personal: [{ key: 'kopi', value: 'kopi susu tanpa gula', updated: iso(day) }, { key: 'kota', value: 'Bandung', updated: iso(day) }],
  profile: '# Profil Pengguna\n- **Nama**: Bara\n- **Minat**: kopi; musik\n- **Lokasi**: Bandung',
  projects: [{ project: { id: 'proj-0001-aaaa', name: 'Skripsi', status: 'active', created: iso(10 * day), updated: iso(day) }, events: [
    { id: 'ev-0001-aaaa', projectId: 'proj-0001-aaaa', kind: 'decision', text: 'Pakai metode kualitatif', at: iso(5 * day) },
    { id: 'ev-0002-aaaa', projectId: 'proj-0001-aaaa', kind: 'next', text: 'Wawancara 5 orang', at: iso(4 * day), resolved: true },
  ] }],
  ...over,
});

describe('portable memory file', () => {
  it('round-trips with the right passphrase and refuses a wrong one or a changed byte', () => {
    const b = bundle();
    const file = sealBundle(b, 'kopi pagi di bandung');
    expect(file.subarray(0, MAGIC.length).equals(MAGIC)).toBe(true);
    expect(file.toString('latin1')).not.toMatch(/Bandung|Skripsi|kualitatif/);
    expect(openBundle(file, 'kopi pagi di bandung')).toEqual(b);
    expect(() => openBundle(file, 'kopi pagi di bandunG')).toThrow(/salah/);
    const tampered = Buffer.from(file); tampered[tampered.length - 3] ^= 1;
    expect(() => openBundle(tampered, 'kopi pagi di bandung')).toThrow(/salah atau file rusak/);
    expect(() => openBundle(Buffer.from('not a memory file at all'), 'x')).toThrow(/bukan file ekspor/);
  });
  it('asks for a usable passphrase', () => {
    expect(passphraseProblem('short')).toMatch(/minimal 8/);
    expect(passphraseProblem('aaaaaaaaaa')).toMatch(/mudah/);
    expect(passphraseProblem('12345678abc')).toMatch(/mudah/);
    expect(passphraseProblem('kopi pagi di bandung')).toBeUndefined();
    expect(() => sealBundle(bundle(), 'short')).toThrow(/minimal 8/);
  });
  it('rejects odd shapes instead of importing half of them', () => {
    expect(() => validateBundle({ ...bundle(), version: 2 })).toThrow(/format/);
    expect(() => validateBundle({ ...bundle(), personal: [{ key: 'x', value: 'y'.repeat(500), updated: iso(0) }] })).toThrow();
    const b = bundle(); (b.projects[0].events[0] as { kind: string }).kind = 'shell';
    expect(() => validateBundle(b)).toThrow();
    const c = bundle(); c.projects[0].project.id = '../../etc';
    expect(() => validateBundle(c)).toThrow();
  });
});

describe('import only adds', () => {
  it('keeps this computer’s values, adds new facts, profile items and project notes', () => {
    const current = { personal: [{ key: 'kopi', value: 'teh tarik', updated: iso(0) }], profile: '# Profil Pengguna\n- **Nama**: Bara\n- **Minat**: kopi\n- **Lokasi**: Jakarta', projectIds: new Set(['proj-0001-aaaa']), eventIds: new Set(['ev-0001-aaaa']) };
    const plan = planImport(bundle(), current);
    expect(plan.personal.map((m) => m.key)).toEqual(['kota']);
    expect(plan.profileFields).toEqual([{ field: 'Minat', value: 'musik' }, { field: 'Lokasi', value: 'Bandung' }]);
    expect(plan.projects).toHaveLength(1);
    expect(plan.projects[0].isNew).toBe(false);
    expect(plan.projects[0].events.map((e) => e.id)).toEqual(['ev-0002-aaaa']);
    expect(plan.summary).toMatch(/1 baru, 1 sudah ada \(tidak ditimpa\)/);
    const merged = mergeProfile(current.profile, plan.profileFields);
    expect(merged).toMatch(/\*\*Minat\*\*: kopi; musik/);
    expect(merged).toMatch(/\*\*Lokasi\*\*: Jakarta/); // a single field keeps this computer's value
  });
  it('respects the 50-fact limit', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ key: 'k' + i, value: 'v', updated: iso(0) }));
    const plan = planImport(bundle(), { personal: many.slice(0, 49), profile: '', projectIds: new Set(), eventIds: new Set() });
    expect(plan.personal).toHaveLength(1);
    expect(plan.summary).toMatch(/dilewati karena batas 50/);
  });
  it('Memory Core imports a project and its events once, on both engines', () => {
    for (const forceJson of [false, true]) {
      const core = openMemoryCore(':memory:', { forceJson });
      const { project, events } = bundle().projects[0];
      expect(core.importProject(project, events)).toEqual({ project: true, events: 2 });
      expect(core.importProject(project, events)).toEqual({ project: false, events: 0 });
      expect(core.events(project.id).map((e) => e.text)).toEqual(['Pakai metode kualitatif', 'Wawancara 5 orang']);
      expect(core.search('kualitatif')[0]?.project.name).toBe('Skripsi');
      expect(core.removeEvents(['ev-0001-aaaa', 'missing'])).toBe(1);
      expect(core.events(project.id)).toHaveLength(1);
      core.close();
    }
  });
});

describe('memory tidy-up', () => {
  const now = new Date('2026-12-02T10:00:00Z');
  const ev = (id: string, kind: 'turn' | 'note' | 'decision' | 'next', text: string, agoDays: number, resolved = false) => ({ id, projectId: 'p1', kind, text, at: iso(agoDays * day), ...(resolved ? { resolved: true } : {}) });
  const project = { id: 'p1', name: 'Toko online', status: 'active' as const, created: iso(100 * day), updated: iso(0) };
  it('summarises old turns, drops duplicates and long-done next steps, keeps decisions', () => {
    const events = [
      ...Array.from({ length: 6 }, (_, i) => ev('t' + i, 'turn', i % 2 ? 'cek harga ongkir ekspedisi untuk toko' : 'bikin deskripsi produk kaos toko', 40 + i)),
      ev('t-new', 'turn', 'update stok kaos', 2),
      ev('d1', 'decision', 'Pakai ekspedisi JNE', 30), ev('d2', 'decision', 'pakai  ekspedisi jne', 10),
      ev('n1', 'next', 'Foto produk', 120, true), ev('n2', 'next', 'Pasang iklan', 5),
    ];
    const plan = planTidy({ projects: [{ project, events }], profile: '- **Minat**: kopi; Kopi; musik', now });
    expect(plan.counts).toEqual({ turns: 6, duplicates: 1, doneNext: 1, profileItems: 1 });
    expect(plan.remove).toEqual(expect.arrayContaining(['t0', 't5', 'd1', 'n1']));
    expect(plan.remove).not.toContain('t-new'); expect(plan.remove).not.toContain('d2'); expect(plan.remove).not.toContain('n2');
    expect(plan.summaries[0].text).toMatch(/6 percakapan lama/);
    expect(plan.summaries[0].text).toMatch(/toko/);
    expect(plan.profile).toBe('- **Minat**: kopi; musik');
    expect(tidyReport(plan, '20261202T100000-before-memory-tidy')).toMatch(/Fakta yang kamu minta diingat tidak disentuh.*Cadangan/);
  });
  it('leaves a tidy memory alone and needs at least five old turns to summarise', () => {
    const plan = planTidy({ projects: [{ project, events: [ev('a', 'turn', 'x y z', 50), ev('b', 'decision', 'ok', 1)] }], profile: '- **Nama**: Bara', now });
    expect(plan.remove).toEqual([]);
    expect(tidyReport(plan)).toMatch(/sudah rapi/);
    expect(dedupeProfile('- **Fakta**: a; b').removed).toBe(0);
    expect(topicWords(['abud tolong cek harga', 'harga kaos berapa'])).toContain('harga');
  });
  it('main wires export, import, tidy and the weekly run with a backup first', () => {
    const m = readFileSync('electron/main.ts', 'utf8');
    const tidy = m.slice(m.indexOf('function tidyMemory('), m.indexOf('function memoryBundle('));
    expect(tidy.indexOf('createBackup(')).toBeLessThan(tidy.indexOf('removeEvents('));
    const apply = m.slice(m.indexOf('case "memoryImportApply"'), m.indexOf('case "memoryTidy"'));
    expect(apply.indexOf('await ask(')).toBeLessThan(apply.indexOf('createBackup('));
    expect(apply.indexOf('createBackup(')).toBeLessThan(apply.indexOf('importProject('));
    expect(m).toMatch(/Date\.now\(\)-last<7\*86400000\)return;tidyMemory\("auto"\)/);
    const preload = readFileSync('electron/preload.ts', 'utf8');
    for (const k of ['memoryExport', 'memoryImportPreview', 'memoryImportApply', 'memoryTidy']) expect(preload).toContain(`"${k}"`);
  });
});
