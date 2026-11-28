import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildIndex, fileCommand, formatHits, parseQuery, search, tokenize } from '../shared/file-index';
import { walkFolders } from '../electron/file-index';

const now = Date.UTC(2026, 10, 28);
describe('file intelligence (F12)', () => {
  it('tokenizes Indonesian text and folds simple suffixes', () => {
    expect(tokenize('Laporan Keuangan dan tagihannya')).toEqual(['lapor', 'keuang', 'tagihan']);
  });
  it('reads type and time words out of a plain query', () => {
    expect(parseQuery('pdf tentang pajak minggu lalu', now)).toEqual({ words: ['pajak'], ext: ['pdf'], since: now - 14 * 86_400_000 });
    expect(parseQuery('cari presentasi kuartal 3', now)).toMatchObject({ words: ['kuartal', '3'], ext: ['ppt', 'pptx'] });
  });
  it('ranks name over folder over text and shows a snippet from the text', () => {
    const ix = buildIndex([
      { path: '/d/Pajak 2026.pdf', name: 'Pajak 2026.pdf', dir: '/d', ext: 'pdf', size: 10, mtime: now },
      { path: '/d/pajak/bukti.png', name: 'bukti.png', dir: '/d/pajak', ext: 'png', size: 10, mtime: now },
      { path: '/d/catatan.md', name: 'catatan.md', dir: '/d', ext: 'md', size: 10, mtime: now, text: 'Rapat hari Senin. Jangan lupa lapor pajak tahunan sebelum Maret.' },
      { path: '/d/resep.md', name: 'resep.md', dir: '/d', ext: 'md', size: 10, mtime: now, text: 'nasi goreng' },
    ], ['/d'], 0, now);
    const hits = search(ix, parseQuery('pajak', now));
    expect(hits.map((h) => h.name)).toEqual(['Pajak 2026.pdf', 'catatan.md', 'bukti.png']);
    expect(hits[1].snippet).toMatch(/lapor pajak tahunan/);
    expect(search(ix, parseQuery('pajak pdf', now)).map((h) => h.name)).toEqual(['Pajak 2026.pdf']);
    expect(formatHits(hits, parseQuery('pajak', now), ix)).toMatch(/Ketemu 3 file/);
    expect(formatHits([], parseQuery('zebra', now), ix)).toMatch(/Tidak ada file yang cocok dengan "zebra"/);
  });
  it('walks approved folders, skipping hidden, secret-like, dependency folders and symlinks', async () => {
    const root = mkdtempSync(join(tmpdir(), 'abud-files-'));
    mkdirSync(join(root, 'Kerja', 'node_modules'), { recursive: true });
    mkdirSync(join(root, '.rahasia'));
    writeFileSync(join(root, 'Kerja', 'notulen rapat.md'), 'Keputusan: anggaran pemasaran naik 10%.');
    writeFileSync(join(root, 'Kerja', 'node_modules', 'x.js'), 'anggaran');
    writeFileSync(join(root, '.rahasia', 'a.txt'), 'anggaran');
    writeFileSync(join(root, '.env'), 'KEY=anggaran');
    writeFileSync(join(root, 'password list.txt'), 'anggaran');
    writeFileSync(join(root, 'foto.bin'), Buffer.from([0, 1, 2]));
    try { symlinkSync('/etc', join(root, 'tautan')); } catch { /* not allowed on some systems */ }
    utimesSync(join(root, 'Kerja', 'notulen rapat.md'), new Date(now), new Date(now));
    const ix = await walkFolders([root], new AbortController().signal);
    expect(ix.files.map((f) => f.name).sort()).toEqual(['foto.bin', 'notulen rapat.md']);
    expect(search(ix, parseQuery('anggaran')).map((h) => h.name)).toEqual(['notulen rapat.md']);
  });
  it('recognises plain requests', () => {
    expect(fileCommand('indeks file saya')).toEqual({ kind: 'build' });
    expect(fileCommand('abud, perbarui indeks file')).toEqual({ kind: 'build' });
    expect(fileCommand('cari file tentang pajak 2026')).toEqual({ kind: 'search', query: 'tentang pajak 2026' });
    expect(fileCommand('file yang berisi anggaran pemasaran?')).toEqual({ kind: 'search', query: 'anggaran pemasaran' });
    expect(fileCommand('cari resep nasi goreng')).toBeUndefined();
  });
});
