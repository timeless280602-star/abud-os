import { describe, expect, it } from 'vitest';
import { extractEntities, buildGraph, graphQuestion, findEntity, describeEntity } from '../shared/entity-graph';

const notes = [
  { id: 'n1', title: 'Rapat proyek Kasir', body: 'Rapat dengan Pak Budi Santoso dari PT Maju Jaya di Bandung tanggal 12 Desember. Bahas proyek Kasir.' },
  { id: 'n2', title: 'Follow up', body: 'Kirim proposal ke Pak Budi Santoso. #penjualan' },
  { id: 'n3', title: 'Liburan', body: 'Ke Yogyakarta bareng Mbak Rina.' },
  { id: 'n4', title: 'Login', body: 'password: rahasia123 untuk Pak Budi' },
];

describe('RC32 entity knowledge graph (MEM-05)', () => {
  it('extracts people, organisations, projects, places, dates and tags', () => {
    const e = extractEntities(notes[0].body + ' ' + notes[1].body, 'x');
    const by = Object.fromEntries(e.map((x) => [x.name, x.kind]));
    expect(by['Budi Santoso']).toBe('orang');
    expect(by['PT Maju Jaya']).toBe('organisasi');
    expect(by['Kasir']).toBe('proyek');
    expect(by['Bandung']).toBe('tempat');
    expect(by['12 Desember']).toBe('tanggal');
    expect(by['penjualan']).toBe('topik');
  });
  it('skips notes that look like secrets', () => {
    expect(extractEntities(notes[3].body)).toEqual([]);
  });
  it('links entities that appear together and answers questions', () => {
    const g = buildGraph(notes);
    const budi = findEntity(g, 'Pak Budi')!;
    expect(budi.sources).toEqual(['n1', 'n2']);
    const text = describeEntity(g, 'budi', new Map(notes.map((n) => [n.id, n.title])));
    expect(text).toMatch(/Budi Santoso · orang · disebut di 2/);
    expect(text).toMatch(/PT Maju Jaya \(organisasi, 1× bersama\)/);
    expect(text).toMatch(/- Rapat proyek Kasir/);
    expect(describeEntity(g, 'Zorro', new Map())).toMatch(/Belum ada catatan/);
  });
  it('parses the questions', () => {
    expect(graphQuestion('apa yang kamu tahu tentang Budi?')).toBe('Budi');
    expect(graphQuestion('siapa itu Mbak Rina')).toBe('Mbak Rina');
    expect(graphQuestion('/graph PT Maju Jaya')).toBe('PT Maju Jaya');
    expect(graphQuestion('apa kabar')).toBeUndefined();
  });
});
