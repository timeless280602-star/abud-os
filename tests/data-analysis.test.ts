import { describe, expect, it } from 'vitest';
import { analyzeTable, dataCommand, formatAnalysis, parseDate, parseNumber, pearson } from '../shared/data-analysis';

describe('parsing', () => {
  it('reads Indonesian and English numbers', () => {
    expect(parseNumber('1.250.000')).toBe(1250000);
    expect(parseNumber('Rp 2,5 jt')).toBe(2500000);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('1,250,000.75')).toBe(1250000.75);
    expect(parseNumber('1.250,75')).toBe(1250.75);
    expect(parseNumber('15%')).toBe(15);
    expect(parseNumber('(500)')).toBe(-500);
    expect(parseNumber('Kopi')).toBeUndefined();
    expect(parseNumber('12 kg')).toBeUndefined();
  });
  it('reads dates', () => {
    expect(parseDate('2026-03-05')).toBe('2026-03-05');
    expect(parseDate('05/03/2026')).toBe('2026-03-05');
    expect(parseDate('5 Maret 2026')).toBe('2026-03-05');
    expect(parseDate('Kopi')).toBeUndefined();
  });
  it('pearson matches a hand-computed value', () => {
    expect(pearson([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])).toBeCloseTo(0.7746, 3);
  });
});

describe('analyzeTable', () => {
  const header = ['Tanggal', 'Produk', 'Kota', 'Unit', 'Omzet', 'Kode'];
  const rows: string[][] = [];
  const prods = ['Kopi', 'Teh', 'Roti'];
  for (let m = 1; m <= 4; m++) for (let k = 0; k < 6; k++) {
    const unit = 5 + k + m; const p = prods[k % 3];
    rows.push([`2026-0${m}-1${k}`, p, k % 2 ? 'Bandung' : 'Jakarta', String(unit), (unit * (p === 'Kopi' ? 15000 : 10000)).toLocaleString('id-ID'), `SKU${m}${k}`]);
  }
  rows.push([...rows[0]]);
  const a = analyzeTable(header, rows);
  it('infers column kinds and skips identifiers', () => {
    expect(a.columns.map((c) => c.kind)).toEqual(['date', 'category', 'category', 'number', 'number', 'text']);
    expect(a.columns[4].money).toBe(true);
  });
  it('computes totals, groups, trend and duplicates exactly', () => {
    const total = rows.reduce((s, r) => s + parseNumber(r[4])!, 0);
    expect(a.columns[4].stats!.sum).toBe(total);
    expect(a.groups[0].measure).toBe('Omzet');
    expect(a.groups.find((g) => g.by === 'Produk')!.best[0]).toBe('Kopi');
    expect(a.trend!.months).toBe(4);
    expect(a.trend!.change).toBeGreaterThan(0);
    expect(a.duplicates).toBe(1);
    expect(a.correlations[0]).toMatchObject({ a: 'Unit', b: 'Omzet' });
  });
  it('formats an Indonesian report that says numbers are computed', () => {
    const text = formatAnalysis(a, 'penjualan.csv');
    expect(text).toMatch(/Temuan utama/); expect(text).toMatch(/Kopi/); expect(text).toMatch(/bukan perkiraan AI/);
  });
  it('flags outliers with Tukey fences', () => {
    const r = Array.from({ length: 12 }, (_, i) => [String(10 + (i % 3))]); r.push(['500']);
    expect(analyzeTable(['Nilai'], r).columns[0].stats!.outliers).toBe(1);
  });
});

describe('dataCommand', () => {
  it('routes natural phrasing', () => {
    expect(dataCommand('analisis data penjualan.xlsx')).toEqual({ kind: 'analyze', target: 'penjualan.xlsx' });
    expect(dataCommand('tolong analisa file D:\\Laporan\\omzet.csv sheet Januari')).toEqual({ kind: 'analyze', target: 'D:\\Laporan\\omzet.csv', sheet: 'Januari' });
    expect(dataCommand('analisis data')).toEqual({ kind: 'help' });
    expect(dataCommand('analisis politik indonesia')).toBeUndefined();
  });
});

import { answerTableQuestion } from '../shared/data-analysis';
describe('answerTableQuestion', () => {
  const header = ['Tanggal', 'Produk', 'Kota', 'Unit', 'Omzet'];
  const rows = [
    ['2026-01-10', 'Kopi', 'Jakarta', '10', '250.000'], ['2026-01-11', 'Teh', 'Bandung', '30', '300.000'],
    ['2026-02-10', 'Kopi', 'Bandung', '5', '125.000'], ['2026-02-11', 'Roti', 'Jakarta', '8', '72.000'],
    ['2026-03-10', 'Kopi', 'Jakarta', '20', '500.000'], ['2026-03-11', 'Teh', 'Jakarta', '12', '120.000'],
  ];
  it('answers best/worst month and category from the rows', () => {
    expect(answerTableQuestion(header, rows, 'bulan apa omzet paling jelek?')).toMatch(/^Bulan dengan Omzet terendah: Feb 2026 \(Rp197\.000\)/);
    expect(answerTableQuestion(header, rows, 'produk apa paling laku?')).toMatch(/^Produk dengan Unit tertinggi: Teh \(42\)/);
    expect(answerTableQuestion(header, rows, 'kota mana omzetnya terbesar')).toMatch(/^Kota dengan Omzet tertinggi: Jakarta \(Rp942\.000\)/);
  });
  it('applies filters named in the question', () => {
    expect(answerTableQuestion(header, rows, 'total omzet kopi di jakarta berapa')).toMatch(/^Total Omzet \(Kopi, Jakarta\): Rp750\.000/);
    expect(answerTableQuestion(header, rows, 'rata-rata unit per kota')).toMatch(/^Rata-rata Unit per kota: 42,5/);
  });
  it('stays out of unrelated questions', () => {
    expect(answerTableQuestion(header, rows, 'siapa presiden pertama indonesia')).toBeUndefined();
    expect(answerTableQuestion(header, rows, 'film terbaik tahun ini apa')).toBeUndefined();
  });
  it('reports ties instead of inventing a winner, and lists the bottom for "paling jelek"', () => {
    const h = ['Produk', 'Unit'];
    const r = [['A', '5'], ['B', '5'], ['C', '2']];
    expect(answerTableQuestion(h, r, 'produk apa yang unit paling banyak')).toMatch(/^Seri tertinggi untuk Unit: A, B \(masing-masing 5\)/);
    expect(answerTableQuestion(h, r, 'produk dengan unit paling sedikit')).toMatch(/^Produk dengan Unit terendah: C \(2\)\.\n\nUrutan terbawah:\n1\. C: 2/);
  });
});
