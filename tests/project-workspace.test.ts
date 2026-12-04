import { describe, expect, it } from 'vitest';
import { mkdtempSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openMemoryCore, ftsQuery, type MemoryCore } from '../electron/memory/core-db';
import { ProjectWorkspace, autoCheckpoint } from '../electron/project-workspace';
import { projectCommand } from '../shared/project-intent';

describe('project commands', () => {
  it.each([
    ['mulai proyek Website Toko Kopi', { kind: 'start', name: 'Website Toko Kopi' }],
    ['bud, bikin project baru: skripsi', { kind: 'start', name: 'skripsi' }],
    ['lanjutkan proyek yang kemarin', { kind: 'resume' }],
    ['lanjutin proyek kemarin dong', { kind: 'resume' }],
    ['lanjutkan proyek skripsi', { kind: 'resume', query: 'skripsi' }],
    ['continue project', { kind: 'resume' }],
    ['proyek aktif apa', { kind: 'status' }],
    ['sampai mana proyeknya?', { kind: 'status' }],
    ['daftar proyek', { kind: 'list' }],
    ['keputusan: pakai warna hitam merah', { kind: 'decision', text: 'pakai warna hitam merah' }],
    ['langkah berikutnya: kirim draf ke dosen', { kind: 'next', text: 'kirim draf ke dosen' }],
    ['todo: beli domain', { kind: 'next', text: 'beli domain' }],
    ['checkpoint', { kind: 'checkpoint' }],
    ['checkpoint: bab 2 selesai', { kind: 'checkpoint', text: 'bab 2 selesai' }],
    ['selesai: beli domain', { kind: 'done-next', text: 'beli domain' }],
    ['tutup proyek', { kind: 'finish' }],
    ['keluar dari proyek', { kind: 'leave' }],
    ['cari di proyek warna logo', { kind: 'search', query: 'warna logo' }],
  ])('%s', (text, expected) => expect(projectCommand(text)).toEqual(expected));
  it.each(['halo', 'buka spotify', 'apa itu proyek open source?', 'jelasin manajemen proyek', 'catat beli susu'])('not a project command: %s', t => expect(projectCommand(t)).toBeUndefined());
});

describe('fts query', () => {
  it('quotes terms so punctuation is never syntax', () => {
    expect(ftsQuery('logo "AND" OR (warna)*')).toBe('"logo"* OR "and"* OR "or"* OR "warna"*');
    expect(ftsQuery('!!!')).toBe('');
  });
});

const engines: [string, (dir: string) => MemoryCore][] = [
  ['sqlite', d => openMemoryCore(join(d, 'core.db'))],
  ['json', d => openMemoryCore(join(d, 'core.db'), { forceJson: true })],
];
describe.each(engines)('memory core (%s)', (engine, open) => {
  it('uses the expected engine', () => { const c = open(mkdtempSync(join(tmpdir(), 'abud-core-'))); expect(c.engine).toBe(engine); c.close(); });
  it('stores projects, events, current, and searches them', () => {
    const d = mkdtempSync(join(tmpdir(), 'abud-core-'));
    const c = open(d);
    const p = c.createProject('Website Toko Kopi'); c.setCurrent(p.id);
    const q = c.createProject('Skripsi Ekonomi');
    c.add(p.id, 'decision', 'Logo memakai warna hitam dan merah');
    c.add(q.id, 'note', 'Dosen pembimbing minta revisi bab dua');
    expect(c.current()?.id).toBe(p.id);
    expect(c.search('logo merah')[0].project.id).toBe(p.id);
    expect(c.search('revisi dosen')[0].project.id).toBe(q.id);
    expect(c.search('skripsi')[0].project.id).toBe(q.id);
    expect(c.search('')).toEqual([]);
    c.close();
    const again = open(d);
    expect(again.current()?.name).toBe('Website Toko Kopi');
    expect(again.events(p.id).map(e => e.kind)).toEqual(['decision']);
    again.close();
  });
  it('keeps the newest 200 owner turns per project', () => {
    const c = open(mkdtempSync(join(tmpdir(), 'abud-core-')));
    const p = c.createProject('X');
    for (let i = 0; i < 205; i++) c.add(p.id, 'turn', 'permintaan nomor ' + i);
    const turns = c.events(p.id, 1000).filter(e => e.kind === 'turn');
    expect(turns).toHaveLength(200);
    expect(turns[0].text).toBe('permintaan nomor 5');
    c.close();
  }, 30_000); // 205 committed SQLite writes; slow on Windows runner disks
  it('resolves a next action by words', () => {
    const c = open(mkdtempSync(join(tmpdir(), 'abud-core-')));
    const p = c.createProject('X');
    c.add(p.id, 'next', 'kirim draf ke dosen'); c.add(p.id, 'next', 'beli domain toko');
    expect(c.resolveNext(p.id, 'domain')?.text).toBe('beli domain toko');
    expect(c.resolveNext(p.id, 'pesawat')).toBeUndefined();
    expect(c.events(p.id).filter(e => e.kind === 'next' && !e.resolved).map(e => e.text)).toEqual(['kirim draf ke dosen']);
    c.close();
  });
  it('rejects empty text and strips control characters', () => {
    const c = open(mkdtempSync(join(tmpdir(), 'abud-core-')));
    const p = c.createProject('X\u0007 Y');
    expect(c.project(p.id)?.name).toBe('X Y');
    expect(() => c.add(p.id, 'note', '   ')).toThrow();
    c.close();
  });
});

describe('workspace: "lanjutkan proyek yang kemarin"', () => {
  const ws = () => { const d = mkdtempSync(join(tmpdir(), 'abud-ws-')); const core = openMemoryCore(join(d, 'core.db')); return { core, w: new ProjectWorkspace(() => core), d }; };
  it('start → log → leave → resume gives the brief', () => {
    const { w, core } = ws();
    expect(w.handle({ kind: 'start', name: 'Website Toko Kopi' }, 'c1')).toMatch(/dimulai/);
    w.handle({ kind: 'decision', text: 'Logo hitam merah' }, 'c1');
    w.handle({ kind: 'next', text: 'Beli domain' }, 'c1');
    w.recordTurn('c1', 'buatin draft halaman menu kopi');
    w.recordTurn('c1', 'ok');
    expect(w.handle({ kind: 'checkpoint' }, 'c1')).toMatch(/draft halaman menu/);
    expect(w.context()).toMatch(/Website Toko Kopi/);
    w.handle({ kind: 'leave' }, 'c1');
    expect(w.context()).toBe('');
    const brief = w.handle({ kind: 'resume' }, 'c2');
    expect(brief).toMatch(/Website Toko Kopi/);
    expect(brief).toMatch(/Logo hitam merah/);
    expect(brief).toMatch(/Beli domain/);
    expect(brief).toMatch(/draft halaman menu kopi/);
    expect(brief).not.toMatch(/\n- ok\n/);
    expect(core.current()?.name).toBe('Website Toko Kopi');
  });
  it('resume by name or content, and honest when nothing matches', () => {
    const { w } = ws();
    expect(w.handle({ kind: 'resume' }, 'c')).toMatch(/Belum ada proyek/);
    w.handle({ kind: 'start', name: 'Skripsi' }, 'c'); w.handle({ kind: 'note', text: 'revisi bab dua dari dosen' }, 'c');
    w.handle({ kind: 'start', name: 'Liburan Bali' }, 'c');
    expect(w.handle({ kind: 'resume', query: 'revisi' }, 'c')).toMatch(/Skripsi/);
    expect(w.handle({ kind: 'resume', query: 'pesawat luar angkasa' }, 'c')).toMatch(/belum menemukan/);
    expect(w.handle({ kind: 'list' }, 'c')).toMatch(/Skripsi \(aktif\)/);
  });
  it('needs an active project to log, and closing keeps the notes', () => {
    const { w } = ws();
    expect(() => w.handle({ kind: 'decision', text: 'x y' }, 'c')).toThrow(/Belum ada proyek aktif/);
    w.handle({ kind: 'start', name: 'A' }, 'c'); w.handle({ kind: 'decision', text: 'pilih opsi B' }, 'c');
    expect(w.handle({ kind: 'finish' }, 'c')).toMatch(/ditutup/);
    expect(w.context()).toBe('');
    expect(w.handle({ kind: 'resume', query: 'A' }, 'c')).toMatch(/pilih opsi B/);
  });
  it('starting an existing name reactivates it', () => {
    const { w, core } = ws();
    w.handle({ kind: 'start', name: 'Skripsi' }, 'c'); w.handle({ kind: 'leave' }, 'c');
    expect(w.handle({ kind: 'start', name: 'skripsi' }, 'c')).toMatch(/sudah ada/);
    expect(core.projects()).toHaveLength(1);
  });
  it('auto checkpoint summarises the latest turns', () => {
    expect(autoCheckpoint([])).toMatch(/Belum ada/);
  });
  it('sqlite file is created on disk', () => { const { d, core } = ws(); expect(existsSync(join(d, core.engine === 'sqlite' ? 'core.db' : 'core.json'))).toBe(true); });
});
