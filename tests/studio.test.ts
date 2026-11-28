import { describe, expect, it } from 'vitest';
import { addVersion, families, history, previewBlocks, rowsFromText, rowsToText, sanitizeStudio, STUDIO_MAX, type StudioEntry } from '../shared/studio';

const base = (id: string, at: number, parentId?: string) => ({ id, title: 'Laporan', format: 'docx' as const, body: 'isi', path: '/o/' + id, bytes: 1, createdAt: at, origin: 'studio' as const, ...(parentId ? { parentId } : {}) });
describe('artifact studio (F11)', () => {
  it('chains versions into one family and lists the latest first', () => {
    let list: StudioEntry[] = [];
    list = addVersion(list, base('a', 1)).list;
    list = addVersion(list, base('b', 2, 'a')).list;
    const third = addVersion(list, base('c', 3, 'a'));
    list = third.list;
    expect(third.entry).toMatchObject({ family: 'a', version: 3, parentId: 'a' });
    list = addVersion(list, { ...base('x', 4), title: 'Lain' }).list;
    expect(families(list).map((f) => [f.id, f.version, f.versions])).toEqual([['x', 1, 1], ['c', 3, 3]]);
    expect(history(list, 'a').map((e) => e.version)).toEqual([3, 2, 1]);
  });
  it('drops superseded versions before whole documents when full', () => {
    let list: StudioEntry[] = [];
    list = addVersion(list, base('keep', 0)).list;
    list = addVersion(list, base('keep2', 0, 'keep')).list;
    for (let i = 0; i < STUDIO_MAX - 1; i++) list = addVersion(list, base('d' + i, i + 1)).list;
    expect(list).toHaveLength(STUDIO_MAX);
    expect(list.some((e) => e.id === 'keep')).toBe(false);
    expect(list.some((e) => e.id === 'keep2')).toBe(true);
  });
  it('previews the same structure documents.py writes and round-trips table text', () => {
    expect(previewBlocks('# Judul\n\nparagraf\n- poin\n## Sub')).toEqual([{ kind: 'h1', text: 'Judul' }, { kind: 'p', text: 'paragraf' }, { kind: 'bullet', text: 'poin' }, { kind: 'h2', text: 'Sub' }]);
    const rows = rowsFromText('Nama | Jumlah\nKopi | 3\n\n');
    expect(rows).toEqual([['Nama', 'Jumlah'], ['Kopi', '3']]);
    expect(rowsToText(rows)).toBe('Nama | Jumlah\nKopi | 3');
  });
  it('ignores malformed stored entries', () => {
    expect(sanitizeStudio([{ ...base('a', 1), family: 'a', version: 1 }, { id: 1 }, null, { ...base('b', 1), family: 'b', version: 1, format: 'exe' }])).toHaveLength(1);
  });
});
