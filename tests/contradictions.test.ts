import { describe, expect, it } from 'vitest';
import { findConflicts, conflictReport } from '../shared/intel/contradictions';

describe('research contradictions', () => {
  it('flags different numbers with the same unit on the same subject', () => {
    const c = findConflicts([
      { id: 1, claim: 'Inflasi Indonesia tahun ini mencapai 3,2 persen menurut laporan' },
      { id: 2, claim: 'Laporan menyebut inflasi Indonesia tahun ini 5 persen' },
    ]);
    expect(c).toEqual([{ a: 1, b: 2, kind: 'number', detail: 'angka berbeda: 3.2% vs 5%' }]);
  });
  it('accepts close numbers and different subjects', () => {
    expect(findConflicts([{ id: 1, claim: 'Baterai bertahan 10 jam pemakaian video' }, { id: 2, claim: 'Baterai bertahan 10,2 jam pemakaian video' }])).toEqual([]);
    expect(findConflicts([{ id: 1, claim: 'Harga kopi naik 10 persen' }, { id: 2, claim: 'Pengguna aplikasi tumbuh 40 persen' }])).toEqual([]);
  });
  it('ignores years as numbers', () => {
    expect(findConflicts([{ id: 1, claim: 'Fitur baru rilis 2024 untuk pengguna Android' }, { id: 2, claim: 'Fitur baru rilis 2025 untuk pengguna Android' }])).toEqual([]);
  });
  it('flags a negation on the same statement', () => {
    const c = findConflicts([
      { id: 1, claim: 'Vaksin ini aman untuk ibu hamil menurut uji klinis' },
      { id: 3, claim: 'Vaksin ini tidak aman untuk ibu hamil menurut uji klinis' },
    ]);
    expect(c[0]).toMatchObject({ a: 1, b: 3, kind: 'negation' });
  });
  it('report says when nothing was found, and nothing for one finding', () => {
    expect(conflictReport([{ id: 1, claim: 'a b c' }])).toBe('');
    expect(conflictReport([{ id: 1, claim: 'kopi enak sekali' }, { id: 2, claim: 'teh hangat manis' }])).toMatch(/tidak ditemukan/);
    expect(conflictReport([{ id: 1, claim: 'Inflasi Indonesia mencapai 3 persen' }, { id: 2, claim: 'Inflasi Indonesia mencapai 7 persen' }])).toMatch(/\[1\] vs \[2\]/);
  });
});
