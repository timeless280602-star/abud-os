/**
 * Deterministic professional calculators (business, research, clinical reference).
 *
 * Numbers are parsed from natural Indonesian/English text and computed with fixed, documented
 * formulas. Nothing here calls a model: the LLM must never be the source of these numbers.
 * Every result lists its inputs, formula, assumptions and limitations so the user can check it.
 */

export type CalcDomain = 'business' | 'research' | 'medical';
export interface CalcResult {
  id: string;
  domain: CalcDomain;
  title: string;
  inputs: [string, string][];
  results: [string, string][];
  formula: string;
  notes: string[];
}
export interface CalcMissing { id: string; title: string; missing: string[]; example: string }
export type CalcOutcome = { kind: 'result'; value: CalcResult } | { kind: 'missing'; value: CalcMissing } | { kind: 'invalid'; title: string; reason: string };

const SCALE: Record<string, number> = {
  rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6, m: 1e9, miliar: 1e9, milyar: 1e9, t: 1e12, triliun: 1e12,
  thousand: 1e3, million: 1e6, mio: 1e6, billion: 1e9, bn: 1e9,
};
const NUM = String.raw`(?:rp\.?\s*)?(-?\d[\d.,]*)\s*(rb|ribu|k|jt|juta|miliar|milyar|m|triliun|t|thousand|million|mio|billion|bn)?\b`;

/** Parse "Rp 2.500.000", "2,5 juta", "50rb", "1.5m", "12,5" into a number. */
export function parseAmount(raw: string, unit?: string): number | undefined {
  let s = raw.trim();
  if (!/\d/.test(s)) return undefined;
  const dots = (s.match(/\./g) ?? []).length, commas = (s.match(/,/g) ?? []).length;
  if (dots && commas) {
    // The later separator is the decimal one: 1.234,56 or 1,234.56
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (dots > 1 || (dots === 1 && /\.\d{3}$/.test(s) && !unit)) s = s.replace(/\./g, '');
  else if (commas > 1 || (commas === 1 && /,\d{3}$/.test(s) && !unit)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n)) return undefined;
  return n * (unit ? SCALE[unit.toLowerCase()] ?? 1 : 1);
}

/** Find the number that follows a label. Labels are tried in priority order, so specific labels win over generic ones. */
function after(text: string, labels: string, allowPercent = false): number | undefined {
  for (const label of labels.split('|')) {
    const re = new RegExp(String.raw`(?:^|\b|(?<=\s))(?:${label})[^\d\n]{0,28}?` + NUM + (allowPercent ? String.raw`\s*%?` : ''), 'i');
    const m = re.exec(text);
    if (m) return parseAmount(m[1], m[2]);
  }
  return undefined;
}

/** The amount right before "jadi/menjadi/ke" ("50 juta jadi 100 juta"), for phrasing without "dari". */
function beforeTo(text: string): number | undefined {
  const m = new RegExp(NUM + String.raw`\s+(?:menjadi|jadi|ke)\s`, 'i').exec(text);
  return m ? parseAmount(m[1], m[2]) : undefined;
}

const nf = (n: number, max = 2) => n.toLocaleString('id-ID', { maximumFractionDigits: max });
const rp = (n: number) => 'Rp' + n.toLocaleString('id-ID', { maximumFractionDigits: 0 });
const pct = (n: number, max = 2) => nf(n * 100, max) + '%';

function missing(id: string, title: string, fields: [string, number | undefined][], example: string): CalcOutcome | undefined {
  const lack = fields.filter(([, v]) => v === undefined).map(([k]) => k);
  return lack.length ? { kind: 'missing', value: { id, title, missing: lack, example } } : undefined;
}

type Calc = { id: string; title: string; domain: CalcDomain; cue: RegExp; run: (t: string) => CalcOutcome };

const CALCS: Calc[] = [
  {
    id: 'sample-proportion', title: 'Ukuran sampel (proporsi, Cochran)', domain: 'research',
    cue: /\b(?:ukuran sampel|jumlah sampel|besar sampel|sample size|rumus slovin|slovin|cochran)\b/i,
    run(t) {
      if (/\b(?:rata-rata|mean|dua kelompok|two groups?|beda rerata|power)\b/i.test(t)) return CALCS.find((c) => c.id === 'sample-means')!.run(t);
      const conf = /(90|95|99)\s*%?\s*(?:confidence|kepercayaan|ci)|(?:confidence|kepercayaan|ci)\D{0,12}(90|95|99)/i.exec(t);
      const level = conf ? Number(conf[1] ?? conf[2]) : 95;
      const z = level === 90 ? 1.6449 : level === 99 ? 2.5758 : 1.96;
      const errRaw = after(t, 'margin of error|margin error|moe|tingkat kesalahan|galat|error|presisi', true);
      const pRaw = after(t, 'proporsi|prevalensi|proportion|p =|p=', true);
      const pop = after(t, 'populasi|population|N =|N=');
      const e = errRaw === undefined ? undefined : errRaw > 1 ? errRaw / 100 : errRaw;
      const p = pRaw === undefined ? 0.5 : pRaw > 1 ? pRaw / 100 : pRaw;
      const lack = missing(this.id, this.title, [['margin of error (mis. 5%)', e]], 'ukuran sampel margin error 5% confidence 95% populasi 2000');
      if (lack) return lack;
      if (e! <= 0 || e! >= 1 || p <= 0 || p >= 1) return { kind: 'invalid', title: this.title, reason: 'Margin of error dan proporsi harus di antara 0 dan 100%.' };
      const n0 = (z * z * p * (1 - p)) / (e! * e!);
      const n = pop && pop > 0 ? n0 / (1 + (n0 - 1) / pop) : n0;
      const results: [string, string][] = [['n (populasi tak hingga)', nf(Math.ceil(n0), 0)]];
      if (pop && pop > 0) results.push(['n setelah koreksi populasi ' + nf(pop, 0), nf(Math.ceil(n), 0)]);
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Tingkat kepercayaan', level + '% (z = ' + z + ')'], ['Margin of error', pct(e!)], ['Proporsi perkiraan', pct(p) + (pRaw === undefined ? ' (default konservatif)' : '')], ...(pop ? [['Populasi', nf(pop, 0)] as [string, string]] : [])],
        results, formula: 'n₀ = z²·p(1−p) ÷ e²; koreksi populasi n = n₀ ÷ (1 + (n₀−1)/N)',
        notes: ['Untuk sampling acak sederhana. Tambahkan cadangan non-respons dan efek desain bila sampling klaster.', 'Slovin = kasus khusus p = 0,5 tanpa z eksplisit; tidak disarankan untuk publikasi.'] } };
    },
  },
  {
    id: 'sample-means', title: 'Ukuran sampel dua kelompok (beda rerata)', domain: 'research',
    cue: /\b(?:sample size|ukuran sampel)\b.*\b(?:mean|rerata|rata-rata)\b/i,
    run(t) {
      const sd = after(t, 'sd|simpangan baku|standar deviasi|standard deviation|sigma');
      const delta = after(t, 'selisih|difference|delta|effect|perbedaan|beda');
      const powRaw = after(t, 'power|kekuatan', true);
      const power = powRaw === undefined ? 0.8 : powRaw > 1 ? powRaw / 100 : powRaw;
      const lack = missing(this.id, this.title, [['simpangan baku (SD)', sd], ['selisih rerata yang ingin dideteksi', delta]], 'ukuran sampel beda rerata dua kelompok SD 10 selisih 5 power 80%');
      if (lack) return lack;
      const zb = power >= 0.9 ? 1.2816 : power >= 0.85 ? 1.0364 : 0.8416;
      if (sd! <= 0 || delta! <= 0) return { kind: 'invalid', title: this.title, reason: 'SD dan selisih harus positif.' };
      const n = (2 * Math.pow(1.96 + zb, 2) * sd! * sd!) / (delta! * delta!);
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['SD', nf(sd!)], ['Selisih', nf(delta!)], ['α (dua sisi)', '0,05'], ['Power', pct(power, 0)]],
        results: [['n per kelompok', nf(Math.ceil(n), 0)], ['Total', nf(Math.ceil(n) * 2, 0)], ['Effect size (Cohen d)', nf(delta! / sd!)]],
        formula: 'n per kelompok = 2(z₁₋α/₂ + z₁₋β)²σ² ÷ δ² (aproksimasi normal)',
        notes: ['Aproksimasi normal; untuk n kecil uji-t membutuhkan sedikit lebih banyak subjek. Power didukung: 80%, 85%, 90%.'] } };
    },
  },
  {
    id: 'break-even', title: 'Titik impas (break-even)', domain: 'business',
    cue: /\b(?:break[- ]?even|bep|titik impas|balik modal(?: berapa unit)?)\b/i,
    run(t) {
      const fixed = after(t, 'biaya tetap|fixed cost|fixed|biaya operasional tetap|overhead');
      const price = after(t, 'harga jual|harga per unit|selling price|price|dijual|jual|harga');
      const variable = after(t, 'biaya variabel|variable cost|variabel|hpp|modal per unit|cogs');
      const lack = missing(this.id, this.title, [['biaya tetap', fixed], ['harga jual per unit', price], ['biaya variabel per unit', variable]], 'BEP biaya tetap 10 juta, harga jual 50rb, biaya variabel 30rb');
      if (lack) return lack;
      const contribution = price! - variable!;
      if (contribution <= 0) return { kind: 'invalid', title: this.title, reason: 'Harga jual harus lebih besar dari biaya variabel per unit; dengan angka ini titik impas tidak pernah tercapai.' };
      const units = fixed! / contribution;
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Biaya tetap', rp(fixed!)], ['Harga jual/unit', rp(price!)], ['Biaya variabel/unit', rp(variable!)]],
        results: [['Margin kontribusi/unit', rp(contribution)], ['Rasio margin kontribusi', pct(contribution / price!)], ['Unit impas', nf(Math.ceil(units), 0) + ' unit (tepatnya ' + nf(units) + ')'], ['Omzet impas', rp(Math.ceil(units) * price!)]],
        formula: 'Unit impas = biaya tetap ÷ (harga jual − biaya variabel)',
        notes: ['Asumsi: harga dan biaya variabel konstan per unit, biaya tetap dalam periode yang sama, belum termasuk pajak.'] } };
    },
  },
  {
    id: 'margin', title: 'Margin & markup', domain: 'business',
    cue: /\b(?:margin(?! (?:of )?error)|markup|mark[- ]up)\b/i,
    run(t) {
      const price = after(t, 'harga jual|dijual|jual|selling price|price');
      const cost = after(t, 'modal|hpp|harga pokok|harga beli|beli|cost|cogs');
      const lack = missing(this.id, this.title, [['harga jual', price], ['modal/HPP', cost]], 'margin harga jual 75rb modal 50rb');
      if (lack) return lack;
      if (price! <= 0 || cost! < 0) return { kind: 'invalid', title: this.title, reason: 'Harga jual harus positif dan modal tidak boleh negatif.' };
      const profit = price! - cost!;
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Harga jual', rp(price!)], ['Modal/HPP', rp(cost!)]],
        results: [['Laba kotor/unit', rp(profit)], ['Margin kotor', pct(profit / price!)], ['Markup', cost! > 0 ? pct(profit / cost!) : 'tak terdefinisi (modal 0)']],
        formula: 'Margin = (jual − modal) ÷ jual; Markup = (jual − modal) ÷ modal',
        notes: ['Margin kotor belum memperhitungkan biaya operasional dan pajak.'] } };
    },
  },
  {
    id: 'cagr', title: 'Pertumbuhan tahunan majemuk (CAGR)', domain: 'business',
    cue: /\b(?:cagr|pertumbuhan (?:tahunan )?(?:rata-rata|majemuk)|compound annual growth)\b/i,
    run(t) {
      const start = after(t, 'dari|awal|start|begin|tahun pertama') ?? beforeTo(t);
      const end = after(t, 'menjadi|jadi|ke|akhir|end|sekarang');
      const y = /(\d+(?:[.,]\d+)?)\s*(?:tahun|thn|years?|yrs?)/i.exec(t);
      const n = y ? parseAmount(y[1]) : undefined;
      const lack = missing(this.id, this.title, [['nilai awal', start], ['nilai akhir', end], ['jumlah tahun', y ? n : undefined]], 'CAGR dari 100 juta menjadi 180 juta selama 3 tahun');
      if (lack) return lack;
      if (start! <= 0 || end! <= 0 || n! <= 0) return { kind: 'invalid', title: this.title, reason: 'Nilai awal, nilai akhir, dan jumlah tahun harus positif.' };
      const cagr = Math.pow(end! / start!, 1 / n!) - 1;
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Nilai awal', nf(start!)], ['Nilai akhir', nf(end!)], ['Periode', nf(n!) + ' tahun']],
        results: [['CAGR', pct(cagr)], ['Total pertumbuhan', pct(end! / start! - 1)]],
        formula: 'CAGR = (akhir ÷ awal)^(1 ÷ tahun) − 1',
        notes: ['CAGR menghaluskan fluktuasi; bukan proyeksi pertumbuhan di masa depan.'] } };
    },
  },
  {
    id: 'loan', title: 'Cicilan pinjaman (anuitas)', domain: 'business',
    cue: /\b(?:cicilan|angsuran|installment|kpr|kredit)\b.*\b(?:bunga|interest)\b|\b(?:bunga|interest)\b.*\b(?:cicilan|angsuran|installment)\b/i,
    run(t) {
      const principal = after(t, 'pinjaman|pokok|plafon|kredit|loan|principal|utang|hutang');
      const rate = after(t, 'bunga|interest|rate', true);
      const tenor = /(\d+)\s*(bulan|bln|months?|tahun|thn|years?)/i.exec(t);
      const months = tenor ? Number(tenor[1]) * (/^(?:tahun|thn|year)/i.test(tenor[2]) ? 12 : 1) : undefined;
      const lack = missing(this.id, this.title, [['jumlah pinjaman', principal], ['bunga per tahun (%)', rate], ['tenor (bulan/tahun)', months]], 'cicilan pinjaman 100 juta bunga 10% per tahun 3 tahun');
      if (lack) return lack;
      if (principal! <= 0 || rate! < 0 || months! <= 0 || rate! > 100) return { kind: 'invalid', title: this.title, reason: 'Pinjaman dan tenor harus positif, bunga antara 0 dan 100% per tahun.' };
      const r = rate! / 100 / 12;
      const pay = r === 0 ? principal! / months! : principal! * r / (1 - Math.pow(1 + r, -months!));
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Pinjaman', rp(principal!)], ['Bunga', nf(rate!) + '% per tahun (efektif/anuitas)'], ['Tenor', months + ' bulan']],
        results: [['Cicilan per bulan', rp(pay)], ['Total dibayar', rp(pay * months!)], ['Total bunga', rp(pay * months! - principal!)]],
        formula: 'Cicilan = P × r ÷ (1 − (1 + r)^−n), r = bunga tahunan ÷ 12',
        notes: ['Asumsi bunga efektif anuitas tetap. Bunga flat, biaya provisi, asuransi, dan denda tidak termasuk; cek simulasi resmi pemberi pinjaman.'] } };
    },
  },
  {
    id: 'percent-change', title: 'Perubahan persentase', domain: 'business',
    cue: /\b(?:naik|turun|kenaikan|penurunan|growth|tumbuh|berubah)\b.*\bberapa (?:persen|%)|\bpersen(?:tase)? (?:kenaikan|penurunan|perubahan)\b/i,
    run(t) {
      const m = new RegExp(String.raw`dari\s*` + NUM + String.raw`.{0,20}?(?:jadi|menjadi|ke)\s*` + NUM, 'i').exec(t);
      const a = m ? parseAmount(m[1], m[2]) : undefined, b = m ? parseAmount(m[3], m[4]) : undefined;
      const lack = missing(this.id, this.title, [['nilai awal', a], ['nilai akhir', b]], 'omzet naik dari 40 juta jadi 52 juta berapa persen');
      if (lack) return lack;
      if (a === 0) return { kind: 'invalid', title: this.title, reason: 'Nilai awal 0, perubahan persentase tidak terdefinisi.' };
      const ch = (b! - a!) / Math.abs(a!);
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Nilai awal', nf(a!)], ['Nilai akhir', nf(b!)]],
        results: [['Perubahan', (ch >= 0 ? '+' : '') + pct(ch)], ['Selisih', nf(b! - a!)]],
        formula: 'Perubahan = (akhir − awal) ÷ |awal|', notes: [] } };
    },
  },
  {
    id: 'bmi', title: 'Indeks massa tubuh (IMT/BMI)', domain: 'medical',
    cue: /\b(?:bmi|imt|indeks massa tubuh|body mass index)\b/i,
    run(t) {
      const w = after(t, 'berat|bb|weight|bobot') ?? (/(\d+(?:[.,]\d+)?)\s*kg\b/i.exec(t) ? parseAmount(/(\d+(?:[.,]\d+)?)\s*kg\b/i.exec(t)![1]) : undefined);
      const hm = /(\d+(?:[.,]\d+)?)\s*(cm|m)\b/i.exec(t.replace(/\d+(?:[.,]\d+)?\s*kg\b/gi, ''));
      let h = hm ? parseAmount(hm[1]) : after(t, 'tinggi|tb|height');
      if (h !== undefined && (hm?.[2].toLowerCase() === 'cm' || h > 3)) h = h / 100;
      const lack = missing(this.id, this.title, [['berat badan (kg)', w], ['tinggi badan (cm)', h]], 'BMI berat 70 kg tinggi 170 cm');
      if (lack) return lack;
      if (w! < 2 || w! > 400 || h! < 0.4 || h! > 2.6) return { kind: 'invalid', title: this.title, reason: 'Berat atau tinggi di luar rentang yang masuk akal; periksa satuan (kg dan cm).' };
      const bmi = w! / (h! * h!);
      const who = bmi < 18.5 ? 'berat badan kurang' : bmi < 25 ? 'normal' : bmi < 30 ? 'berat badan lebih' : 'obesitas';
      const asia = bmi < 18.5 ? 'kurang' : bmi < 23 ? 'normal' : bmi < 25 ? 'berisiko (overweight)' : bmi < 30 ? 'obesitas I' : 'obesitas II';
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Berat', nf(w!) + ' kg'], ['Tinggi', nf(h! * 100) + ' cm']],
        results: [['IMT', nf(bmi, 1) + ' kg/m²'], ['Kategori WHO', who], ['Kategori Asia-Pasifik (WHO WPRO 2000)', asia]],
        formula: 'IMT = berat (kg) ÷ tinggi² (m²)',
        notes: ['Hanya untuk dewasa ≥18 tahun, bukan ibu hamil. Tidak membedakan massa otot dan lemak.', 'Referensi pendukung untuk tenaga kesehatan, bukan diagnosis.'] } };
    },
  },
  {
    id: 'egfr', title: 'eGFR CKD-EPI 2021 (tanpa ras)', domain: 'medical',
    cue: /\b(?:egfr|gfr|laju filtrasi glomerulus|ckd[- ]?epi)\b/i,
    run(t) {
      const crM = /\b(?:kreatinin|creatinine|scr|cr)\D{0,14}?(\d+(?:[.,]\d+)?)\s*(mg\s*\/\s*dl|µmol\s*\/\s*l|umol\s*\/\s*l|μmol\s*\/\s*l)?/i.exec(t);
      const age = after(t, 'usia|umur|age') ?? (/(\d{1,3})\s*(?:tahun|th|thn|y(?:ea)?rs?|yo)\b/i.exec(t) ? Number(/(\d{1,3})\s*(?:tahun|th|thn|y(?:ea)?rs?|yo)\b/i.exec(t)![1]) : undefined);
      const female = /\b(?:perempuan|wanita|female|woman|cewek|ibu)\b/i.test(t);
      const male = /\b(?:laki-laki|laki|pria|male|man|cowok|bapak)\b/i.test(t);
      const unit = crM?.[2]?.replace(/\s/g, '').toLowerCase();
      const lack = missing(this.id, this.title, [['kreatinin serum + satuan (mg/dL atau µmol/L)', crM && unit ? 1 : undefined], ['usia', age], ['jenis kelamin', female || male ? 1 : undefined]], 'eGFR kreatinin 1,2 mg/dL usia 60 tahun laki-laki');
      if (lack) return lack;
      if (female && male) return { kind: 'invalid', title: this.title, reason: 'Jenis kelamin ambigu; sebutkan satu.' };
      let scr = parseAmount(crM![1])!;
      if (unit!.includes('mol')) scr = scr / 88.4;
      if (age! < 18) return { kind: 'invalid', title: this.title, reason: 'CKD-EPI 2021 hanya untuk dewasa ≥18 tahun. Untuk anak gunakan persamaan pediatrik (mis. Schwartz bedside).' };
      if (scr < 0.1 || scr > 20) return { kind: 'invalid', title: this.title, reason: 'Kreatinin di luar rentang yang masuk akal; periksa satuan.' };
      const k = female ? 0.7 : 0.9, a = female ? -0.241 : -0.302;
      const gfr = 142 * Math.pow(Math.min(scr / k, 1), a) * Math.pow(Math.max(scr / k, 1), -1.2) * Math.pow(0.9938, age!) * (female ? 1.012 : 1);
      const stage = gfr >= 90 ? 'G1' : gfr >= 60 ? 'G2' : gfr >= 45 ? 'G3a' : gfr >= 30 ? 'G3b' : gfr >= 15 ? 'G4' : 'G5';
      return { kind: 'result', value: { id: this.id, domain: this.domain, title: this.title,
        inputs: [['Kreatinin serum', nf(scr, 2) + ' mg/dL' + (unit!.includes('mol') ? ' (dikonversi dari µmol/L ÷ 88,4)' : '')], ['Usia', age + ' tahun'], ['Jenis kelamin', female ? 'perempuan' : 'laki-laki']],
        results: [['eGFR', nf(gfr, 0) + ' mL/menit/1,73 m²'], ['Kategori GFR (KDIGO)', stage]],
        formula: '142 × min(Scr/κ,1)^α × max(Scr/κ,1)^−1,200 × 0,9938^usia × 1,012 [perempuan]; κ 0,7/0,9, α −0,241/−0,302 (Inker dkk., NEJM 2021)',
        notes: ['Tidak valid pada AKI/kreatinin tidak stabil, kehamilan, massa otot ekstrem, amputasi, atau diet ekstrem.', 'Klasifikasi CKD membutuhkan bukti ≥3 bulan dan albuminuria. Referensi pendukung untuk tenaga kesehatan, bukan diagnosis atau dasar dosis tanpa telaah klinis.'] } };
    },
  },
];

/** Route a natural-language request to a deterministic calculator. Undefined = not a calculation request. */
export function proCalc(raw: string): CalcOutcome | undefined {
  const t = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (t.length > 600) return undefined;
  // Explanations ("apa itu BMI", "jelasin rumus CAGR") go to the model; only computations come here.
  const asksConcept = /^(?:apa itu|apa sih|jelas\w*|what is|explain|definisi)\b/i.test(t) && !/\d/.test(t);
  if (asksConcept) return undefined;
  for (const c of CALCS) if (c.cue.test(t)) {
    if (!/\d/.test(t) && !/\b(?:hitung\w*|calculate|berapa)\b/i.test(t)) return undefined;
    return c.run(t);
  }
  return undefined;
}

export function formatCalc(o: CalcOutcome): string {
  if (o.kind === 'invalid') return `${o.title}\nTidak dihitung: ${o.reason}`;
  if (o.kind === 'missing') return `${o.value.title}\nData yang masih dibutuhkan: ${o.value.missing.join(', ')}.\nContoh: "${o.value.example}"`;
  const v = o.value;
  return [
    v.title + ' · dihitung lokal dengan rumus tetap',
    '', 'Input:', ...v.inputs.map(([k, x]) => `• ${k}: ${x}`),
    '', 'Hasil:', ...v.results.map(([k, x]) => `• ${k}: ${x}`),
    '', 'Rumus: ' + v.formula,
    ...(v.notes.length ? ['', ...v.notes.map((n) => 'Catatan: ' + n)] : []),
  ].join('\n');
}

export const CALCULATORS = CALCS.map(({ id, title, domain }) => ({ id, title, domain }));
