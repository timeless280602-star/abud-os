import { describe, expect, it } from 'vitest';
import { parseAmount, proCalc, formatCalc } from '../shared/pro/calc';

const result = (t: string) => { const o = proCalc(t); if (o?.kind !== 'result') throw Error(t + ' → ' + JSON.stringify(o)); return o.value; };
const row = (t: string, label: string) => result(t).results.find(([k]) => k.startsWith(label))?.[1];

describe('Indonesian amount parsing', () => {
  it.each([
    ['2.500.000', undefined, 2500000], ['2,5', 'juta', 2500000], ['50', 'rb', 50000], ['1.5', 'm', 1.5e9],
    ['12,5', undefined, 12.5], ['1.234,56', undefined, 1234.56], ['1,234.56', undefined, 1234.56], ['75', 'ribu', 75000],
  ])('%s %s → %d', (raw, unit, want) => expect(parseAmount(raw, unit)).toBeCloseTo(want));
});

describe('deterministic professional calculators', () => {
  it('break-even with Indonesian shorthand', () => {
    const v = result('Bud hitung BEP biaya tetap 10 juta, harga jual 50rb, biaya variabel 30rb');
    expect(v.results.find(([k]) => k === 'Unit impas')?.[1]).toMatch(/^500 unit/);
    expect(v.results.find(([k]) => k === 'Omzet impas')?.[1]).toBe('Rp25.000.000');
  });
  it('refuses break-even when price does not cover variable cost', () => {
    expect(proCalc('titik impas biaya tetap 5 juta harga jual 20rb biaya variabel 25rb')?.kind).toBe('invalid');
  });
  it('asks only for the missing inputs', () => {
    const o = proCalc('berapa titik impas kalau harga jual 50rb');
    expect(o?.kind).toBe('missing');
    if (o?.kind === 'missing') expect(o.value.missing).toEqual(['biaya tetap', 'biaya variabel per unit']);
  });
  it('margin and markup', () => {
    expect(row('margin harga jual 75rb modal 50rb', 'Margin kotor')).toBe('33,33%');
    expect(row('margin harga jual 75rb modal 50rb', 'Markup')).toBe('50%');
  });
  it('CAGR', () => expect(row('CAGR dari 100 juta menjadi 180 juta selama 3 tahun', 'CAGR')).toBe('21,64%'));
  it('loan annuity matches the closed form', () => {
    // 100 jt, 10%/yr, 36 months → 3.226.719 (standard amortisation table)
    expect(row('cicilan pinjaman 100 juta bunga 10% per tahun 3 tahun', 'Cicilan per bulan')).toBe('Rp3.226.719');
  });
  it('percentage change', () => expect(row('omzet naik dari 40 juta jadi 52 juta berapa persen', 'Perubahan')).toBe('+30%'));
  it('Cochran sample size with finite population correction', () => {
    expect(row('ukuran sampel margin error 5% confidence 95%', 'n (populasi')).toBe('385');
    expect(row('ukuran sampel margin error 5% confidence 95% populasi 2000', 'n setelah')).toBe('323');
  });
  it('two-group means sample size', () => expect(row('ukuran sampel beda rerata dua kelompok SD 10 selisih 5 power 80%', 'n per kelompok')).toBe('63'));
  it('BMI with WHO and Asia-Pacific categories', () => {
    expect(row('BMI berat 70 kg tinggi 170 cm', 'IMT')).toBe('24,2 kg/m²');
    expect(row('BMI berat 70 kg tinggi 170 cm', 'Kategori Asia')).toBe('berisiko (overweight)');
  });
  it('eGFR CKD-EPI 2021 matches the published equation, with unit conversion and eligibility', () => {
    // Expected values computed independently from the published 2021 equation (Inker et al., NEJM 2021).
    expect(row('eGFR kreatinin 1,2 mg/dL usia 60 tahun laki-laki', 'eGFR')).toBe('69 mL/menit/1,73 m²');
    expect(row('egfr creatinine 106 umol/L age 60 male', 'eGFR')).toBe('69 mL/menit/1,73 m²');
    expect(row('eGFR kreatinin 0,8 mg/dL usia 45 tahun perempuan', 'eGFR')).toBe('93 mL/menit/1,73 m²');
    expect(proCalc('eGFR kreatinin 0,6 mg/dL usia 12 tahun perempuan')?.kind).toBe('invalid');
    expect(proCalc('eGFR kreatinin 1,2 usia 60 tahun laki-laki')?.kind).toBe('missing'); // unit required
  });
  it('leaves explanations and unrelated text to the model', () => {
    for (const t of ['apa itu BMI', 'jelasin rumus CAGR', 'margin of error itu apa', 'bikin laporan margin bulan ini dong', 'buka kalkulator']) expect(proCalc(t)).toBeUndefined();
  });
  it('formats inputs, formula and limitations', () => {
    const text = formatCalc(proCalc('BMI berat 70 kg tinggi 170 cm')!);
    expect(text).toMatch(/Rumus: IMT = berat/);
    expect(text).toMatch(/bukan diagnosis/);
  });
});

import { localSpeech } from '../shared/local-result';
describe('calculator voice summary', () => {
  it('speaks only title and results', () => {
    const s = localSpeech(formatCalc(proCalc('margin harga jual 75rb modal 50rb')!));
    expect(s).toBe('Margin & markup. Laba kotor/unit: Rp25.000. Margin kotor: 33,33%. Markup: 50%.');
  });
});
