/**
 * Deterministic data analysis for a table the user points ABUD at (CSV/TSV/XLSX rows).
 * Every number in the report is computed here, not by a model: column types, descriptive stats,
 * outliers (Tukey IQR), strongest correlations, the best and worst categories, and the monthly trend.
 * Reads Indonesian number formats ("1.250.000", "12,5", "Rp 2,5 jt", "15%"). File content is data.
 */
export type ColumnKind = 'number' | 'date' | 'category' | 'text' | 'empty';
export interface NumberStats { count: number; sum: number; mean: number; median: number; min: number; max: number; std: number; q1: number; q3: number; outliers: number }
export interface ColumnReport { name: string; kind: ColumnKind; missing: number; distinct: number; stats?: NumberStats; top?: [string, number][]; from?: string; to?: string; percent?: boolean; money?: boolean }
export interface Correlation { a: string; b: string; r: number; n: number }
export interface GroupInsight { by: string; measure: string; best: [string, number]; worst: [string, number]; share: number; groups: number }
export interface Trend { date: string; measure: string; first: [string, number]; last: [string, number]; change: number; months: number; peak: [string, number] }
export interface TableAnalysis { rows: number; columns: ColumnReport[]; duplicates: number; correlations: Correlation[]; groups: GroupInsight[]; trend?: Trend; insights: string[]; truncated?: boolean }

const UNIT: Record<string, number> = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6, m: 1e6, mio: 1e6, miliar: 1e9, milyar: 1e9, b: 1e9, t: 1e12, triliun: 1e12 };
/** Parses a cell as a number, or undefined. Handles "1.250.000", "1,250,000.5", "12,5", "Rp 2,5 jt", "-3%", "(500)". */
export function parseNumber(raw: string): number | undefined {
  let s = String(raw ?? '').trim().toLowerCase();
  if (!s || s.length > 40) return undefined;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
  s = s.replace(/^(?:rp\.?|idr|usd|\$|€)\s*/, '').replace(/\s*(?:rp|idr)$/, '');
  const pct = s.endsWith('%'); if (pct) s = s.slice(0, -1).trim();
  const u = /^(-?[\d.,]+)\s*([a-z]+)?$/.exec(s);
  if (!u) return undefined;
  let [, num, unit] = u;
  if (unit && !(unit in UNIT)) return undefined;
  if (num.startsWith('-')) { neg = !neg; num = num.slice(1); }
  const dots = (num.match(/\./g) ?? []).length, commas = (num.match(/,/g) ?? []).length;
  if (dots && commas) num = num.lastIndexOf(',') > num.lastIndexOf('.') ? num.replace(/\./g, '').replace(',', '.') : num.replace(/,/g, '');
  else if (dots > 1 || (dots === 1 && /^\d{1,3}\.\d{3}$/.test(num) && !unit)) num = num.replace(/\./g, '');
  else if (commas > 1 || (commas === 1 && /^\d{1,3},\d{3}$/.test(num) && !unit)) num = num.replace(/,/g, '');
  else if (commas === 1) num = num.replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(num) && !/^\d*\.\d+$/.test(num)) return undefined;
  const v = Number(num) * (unit ? UNIT[unit] : 1) * (neg ? -1 : 1);
  return Number.isFinite(v) ? v : undefined;
}
const MONTHS: Record<string, number> = { jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3, apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, jul: 7, juli: 7, agu: 8, agt: 8, agustus: 8, aug: 8, sep: 9, september: 9, okt: 10, oktober: 10, oct: 10, nov: 11, november: 11, des: 12, desember: 12, dec: 12 };
/** Parses a date cell to "YYYY-MM-DD", or undefined. ISO, D/M/Y (Indonesian order) and "5 Januari 2026". */
export function parseDate(raw: string): string | undefined {
  const s = String(raw ?? '').trim().toLowerCase();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[t ].*)?$/.exec(s);
  if (r) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) [d, m, y] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/.exec(s)) && MONTHS[r[2]]) [d, m, y] = [+r[1], MONTHS[r[2]], +r[3]];
  else if ((r = /^(\d{4})-(\d{1,2})$/.exec(s))) [y, m, d] = [+r[1], +r[2], 1];
  else return undefined;
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const quantile = (sorted: number[], q: number) => { const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
export function describe(values: number[]): NumberStats {
  const v = [...values].sort((a, b) => a - b), n = v.length;
  const sum = v.reduce((a, b) => a + b, 0), mean = sum / n;
  const std = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const q1 = quantile(v, 0.25), q3 = quantile(v, 0.75), iqr = q3 - q1;
  const outliers = n >= 8 && iqr > 0 ? v.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr).length : 0;
  return { count: n, sum, mean, median: quantile(v, 0.5), min: v[0], max: v[n - 1], std, q1, q3, outliers };
}
export function pearson(xs: number[], ys: number[]): number {
  const n = xs.length; if (n < 3) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

const ID_LIKE = /^(?:id|no|nomor|kode|nik|nim|nip|sku|phone|telepon|hp|kodepos|zip)\b|(?:_id|id)$/i;
export function analyzeTable(header: string[], rows: string[][], truncated = false): TableAnalysis {
  const names = header.map((h, i) => (h || `Kolom ${i + 1}`).slice(0, 80));
  const n = rows.length;
  const cells = (i: number) => rows.map((r) => String(r[i] ?? '').trim());
  const columns: ColumnReport[] = [];
  const numeric = new Map<number, (number | undefined)[]>(), dates = new Map<number, (string | undefined)[]>(), cats = new Map<number, string[]>();
  names.forEach((name, i) => {
    const vals = cells(i), present = vals.filter(Boolean), missing = n - present.length;
    const distinct = new Set(present).size;
    if (!present.length) { columns.push({ name, kind: 'empty', missing, distinct: 0 }); return; }
    const nums = vals.map((v) => (v ? parseNumber(v) : undefined)), numOk = nums.filter((x) => x !== undefined).length;
    const ds = vals.map((v) => (v ? parseDate(v) : undefined)), dateOk = ds.filter(Boolean).length;
    const idLike = ID_LIKE.test(name) && distinct === present.length;
    if (dateOk >= present.length * 0.9) {
      const sorted = (ds.filter(Boolean) as string[]).sort();
      dates.set(i, ds); columns.push({ name, kind: 'date', missing, distinct, from: sorted[0], to: sorted[sorted.length - 1] });
    } else if (numOk >= present.length * 0.9 && !idLike) {
      numeric.set(i, nums);
      columns.push({ name, kind: 'number', missing, distinct, stats: describe(nums.filter((x): x is number => x !== undefined)), percent: present.some((v) => v.endsWith('%')), money: present.some((v) => /^\(?\s*(?:rp|idr)/i.test(v)) || /harga|omzet|biaya|pendapatan|penjualan|revenue|sales|gaji|profit|laba|rupiah|nominal|total/i.test(name) });
    } else {
      const counts = new Map<string, number>(); for (const v of present) counts.set(v, (counts.get(v) ?? 0) + 1);
      const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
      const category = !idLike && distinct <= Math.max(20, present.length * 0.5) && present.every((v) => v.length <= 60);
      if (category) cats.set(i, vals);
      columns.push({ name, kind: category ? 'category' : 'text', missing, distinct, top });
    }
  });
  const seen = new Set<string>(); let duplicates = 0;
  for (const r of rows) { const k = r.join('\u0001'); if (seen.has(k)) duplicates++; else seen.add(k); }

  const correlations: Correlation[] = [];
  const numIdx = [...numeric.keys()];
  for (let a = 0; a < numIdx.length; a++) for (let b = a + 1; b < numIdx.length; b++) {
    const xa = numeric.get(numIdx[a])!, xb = numeric.get(numIdx[b])!, xs: number[] = [], ys: number[] = [];
    for (let k = 0; k < n; k++) if (xa[k] !== undefined && xb[k] !== undefined) { xs.push(xa[k]!); ys.push(xb[k]!); }
    const r = pearson(xs, ys);
    if (xs.length >= 5 && Math.abs(r) >= 0.5 && Math.abs(r) < 0.9999) correlations.push({ a: names[numIdx[a]], b: names[numIdx[b]], r, n: xs.length });
  }
  correlations.sort((x, y) => Math.abs(y.r) - Math.abs(x.r));

  // The main measure: a money-like column if present, else the numeric column with the largest total.
  const measureIdx = numIdx.length ? [...numIdx].sort((a, b) => score(b) - score(a))[0] : undefined;
  function score(i: number) { const c = columns[i]; return (c.money ? 1e18 : 0) + Math.abs(c.stats!.sum); }
  const groups: GroupInsight[] = [];
  if (measureIdx !== undefined) for (const [ci, vals] of cats) {
    const tot = new Map<string, number>(); const m = numeric.get(measureIdx)!;
    vals.forEach((g, k) => { if (g && m[k] !== undefined) tot.set(g, (tot.get(g) ?? 0) + m[k]!); });
    if (tot.size < 2) continue;
    const sorted = [...tot].sort((a, b) => b[1] - a[1]); const all = sorted.reduce((s, x) => s + x[1], 0);
    groups.push({ by: names[ci], measure: names[measureIdx], best: sorted[0], worst: sorted[sorted.length - 1], share: all ? sorted[0][1] / all : 0, groups: tot.size });
  }
  groups.sort((a, b) => b.share - a.share);

  let trend: Trend | undefined;
  const dateIdx = [...dates.keys()][0];
  if (dateIdx !== undefined && measureIdx !== undefined) {
    const by = new Map<string, number>(), ds = dates.get(dateIdx)!, m = numeric.get(measureIdx)!;
    ds.forEach((d, k) => { if (d && m[k] !== undefined) by.set(d.slice(0, 7), (by.get(d.slice(0, 7)) ?? 0) + m[k]!); });
    const months = [...by].sort((a, b) => a[0].localeCompare(b[0]));
    if (months.length >= 2) {
      const first = months[0], last = months[months.length - 1], peak = months.reduce((a, b) => (b[1] > a[1] ? b : a));
      trend = { date: names[dateIdx], measure: names[measureIdx], first, last, change: first[1] ? (last[1] - first[1]) / Math.abs(first[1]) : 0, months: months.length, peak };
    }
  }
  const out: TableAnalysis = { rows: n, columns, duplicates, correlations: correlations.slice(0, 5), groups: groups.slice(0, 3), trend, insights: [], truncated };
  out.insights = insights(out);
  return out;
}

export const fmt = (v: number, money = false) => (money ? 'Rp' : '') + v.toLocaleString('id-ID', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2 });
const pctf = (v: number) => (v * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
const mon = (ym: string) => { const [y, m] = ym.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][+m - 1] + ' ' + y; };
function insights(a: TableAnalysis): string[] {
  const out: string[] = [];
  const money = (name: string) => !!a.columns.find((c) => c.name === name)?.money;
  if (a.trend) { const t = a.trend; out.push(`${t.measure} ${t.change >= 0 ? 'naik' : 'turun'} ${pctf(Math.abs(t.change))} dari ${mon(t.first[0])} (${fmt(t.first[1], money(t.measure))}) ke ${mon(t.last[0])} (${fmt(t.last[1], money(t.measure))}); puncaknya ${mon(t.peak[0])}.`); }
  for (const g of a.groups.slice(0, 2)) out.push(`${g.by} dengan ${g.measure} terbesar: ${g.best[0]} (${fmt(g.best[1], money(g.measure))}, ${pctf(g.share)} dari total). Terkecil: ${g.worst[0]} (${fmt(g.worst[1], money(g.measure))}).`);
  for (const c of a.correlations.slice(0, 2)) out.push(`${c.a} dan ${c.b} ${c.r > 0 ? 'cenderung naik bersama' : 'cenderung berlawanan arah'} (korelasi ${c.r.toLocaleString('id-ID', { maximumFractionDigits: 2 })}, ${c.n} baris). Ini hubungan, belum tentu sebab-akibat.`);
  for (const c of a.columns) if (c.stats?.outliers) out.push(`${c.name} punya ${c.stats.outliers} nilai yang jauh dari kebanyakan data (di luar ${fmt(c.stats.q1 - 1.5 * (c.stats.q3 - c.stats.q1), c.money)} sampai ${fmt(c.stats.q3 + 1.5 * (c.stats.q3 - c.stats.q1), c.money)}); cek apakah salah ketik atau memang kejadian khusus.`);
  const holes = a.columns.filter((c) => c.kind !== 'empty' && c.missing / Math.max(1, a.rows) >= 0.1);
  if (holes.length) out.push(`Data kosong cukup banyak di: ${holes.map((c) => `${c.name} (${pctf(c.missing / a.rows)})`).join(', ')}.`);
  if (a.duplicates) out.push(`Ada ${a.duplicates} baris yang persis sama dengan baris lain; mungkin data dobel.`);
  if (!out.length) out.push('Tidak ada pola menonjol yang bisa disimpulkan dari angka saja.');
  return out.slice(0, 8);
}

export function formatAnalysis(a: TableAnalysis, source: string): string {
  const kinds: Record<ColumnKind, string> = { number: 'angka', date: 'tanggal', category: 'kategori', text: 'teks', empty: 'kosong' };
  const lines = [`Analisis data: ${source}`, `${a.rows.toLocaleString('id-ID')} baris, ${a.columns.length} kolom${a.truncated ? ' (dipotong di 50.000 baris pertama)' : ''}.`, '', 'Temuan utama:', ...a.insights.map((x) => `- ${x}`), '', 'Ringkasan kolom:'];
  for (const c of a.columns) {
    let d = `- ${c.name} (${kinds[c.kind]}${c.missing ? `, ${c.missing} kosong` : ''})`;
    if (c.stats) { const s = c.stats; d += `: total ${fmt(s.sum, c.money)}, rata-rata ${fmt(s.mean, c.money)}, median ${fmt(s.median, c.money)}, min ${fmt(s.min, c.money)}, maks ${fmt(s.max, c.money)}`; }
    else if (c.kind === 'date') d += `: ${c.from} sampai ${c.to}`;
    else if (c.top?.length) d += `: ${c.distinct} nilai berbeda, terbanyak ${c.top.slice(0, 3).map(([v, k]) => `${v} (${k})`).join(', ')}`;
    lines.push(d);
  }
  lines.push('', 'Semua angka dihitung langsung dari file, bukan perkiraan AI. Isi file diperlakukan sebagai data.');
  return lines.join('\n');
}

export type DataCommand = { kind: 'analyze'; target: string; sheet?: string } | { kind: 'help' };
export function dataCommand(raw: string): DataCommand | undefined {
  const t = raw.trim();
  const m = /^(?:tolong\s+|bud,?\s+)?(?:analisis|analisa|analisakan|analisiskan|analyze|olah|bedah|profil(?:kan)?)\s+(?:data|dataset|file|tabel|spreadsheet|excel|csv|sheet)(?:\s+(?:dari|di|pada|ini))?\s*(.*)$/i.exec(t);
  if (!m) return undefined;
  let target = m[1].trim().replace(/^["'`]|["'`]$/g, '');
  let sheet: string | undefined;
  const sm = /\s+sheet\s+["']?([^"']+)["']?$/i.exec(target); if (sm) { sheet = sm[1].trim(); target = target.slice(0, sm.index).trim(); }
  return target ? { kind: 'analyze', target, ...(sheet ? { sheet } : {}) } : { kind: 'help' };
}
export const DATA_HELP = 'Sebut file CSV atau Excel yang mau dianalisis, misalnya "analisis data penjualan.xlsx" atau "analisis data D:\\Laporan\\omzet.csv". File harus ada di folder yang diizinkan (Pengaturan → Skills).';

/**
 * Follow-up questions about the table analysed last ("bulan apa omzet paling jelek?", "produk apa
 * paling laku?", "total omzet di Bandung?"). Answered from the rows, or undefined when the question is
 * not clearly about this table (then the normal chat answers it).
 */
const OP_MAX = /\b(?:tertinggi|terbesar|terbanyak|paling (?:tinggi|besar|banyak|laku|bagus|ramai|untung)|terlaris|terbaik|maksimum|max|top)\b/i;
const OP_MIN = /\b(?:terendah|terkecil|tersedikit|paling (?:rendah|kecil|sedikit|jelek|sepi|buruk|rugi)|terburuk|minimum|min)\b/i;
const OP_SUM = /\b(?:total|jumlah|berapa (?:total|banyak)|sum)\b/i;
const OP_AVG = /\b(?:rata[- ]?rata|rerata|average|mean)\b/i;
const norm = (s: string) => s.toLowerCase().replace(/[_\-]+/g, ' ').trim();
export function answerTableQuestion(header: string[], rows: string[][], question: string): string | undefined {
  const q = norm(question);
  const op = OP_MAX.test(q) ? 'max' : OP_MIN.test(q) ? 'min' : OP_AVG.test(q) ? 'avg' : OP_SUM.test(q) ? 'sum' : undefined;
  if (!op) return undefined;
  const a = analyzeTable(header, rows);
  const idx = (name: string) => header.findIndex((h, i) => (h || `Kolom ${i + 1}`).slice(0, 80) === name);
  const numericCols = a.columns.filter((c) => c.kind === 'number');
  const named = (c: ColumnReport) => norm(c.name).length >= 3 && q.includes(norm(c.name));
  const measure = numericCols.find(named) ?? (/\b(?:laku|terlaris)\b/.test(q) ? numericCols.find((c) => /unit|qty|jumlah|terjual|kuantitas/i.test(c.name)) : undefined) ?? [...numericCols].sort((x, y) => (y.money ? 1 : 0) - (x.money ? 1 : 0) || Math.abs(y.stats!.sum) - Math.abs(x.stats!.sum))[0];
  if (!measure) return undefined;
  const mi = idx(measure.name);
  const cats = a.columns.filter((c) => c.kind === 'category');
  const dateCol = a.columns.find((c) => c.kind === 'date');
  // A filter: a category value named in the question ("di Bandung", "produk Kopi").
  const filters: [number, string][] = [];
  for (const c of cats) { const ci = idx(c.name); for (const v of new Set(rows.map((r) => r[ci]).filter(Boolean))) if (norm(v).length >= 3 && new RegExp(`\\b${norm(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(q)) filters.push([ci, v]); }
  const byMonth = !!dateCol && /\b(?:bulan|month|bulanan|per bulan)\b/.test(q);
  const group = byMonth ? undefined : cats.find((c) => named(c) && !filters.some(([ci]) => ci === idx(c.name))) ?? (/\b(?:produk|barang|item)\b/.test(q) ? cats.find((c) => /produk|barang|item|nama/i.test(c.name)) : undefined) ?? (/\b(?:kota|cabang|wilayah|daerah|toko)\b/.test(q) ? cats.find((c) => /kota|cabang|wilayah|daerah|toko|region/i.test(c.name)) : undefined);
  if (!named(measure) && !group && !byMonth && !filters.length) return undefined;
  const rowsF = rows.filter((r) => filters.every(([ci, v]) => r[ci] === v));
  const where = filters.length ? ` (${filters.map(([, v]) => v).join(', ')})` : '';
  const val = (r: string[]) => parseNumber(String(r[mi] ?? ''));
  const money = !!measure.money;
  if (byMonth || group) {
    const gi = byMonth ? idx(dateCol!.name) : idx(group!.name);
    const totals = new Map<string, number>();
    for (const r of rowsF) { const v = val(r); if (v === undefined) continue; const key = byMonth ? parseDate(r[gi])?.slice(0, 7) : r[gi]; if (key) totals.set(key, (totals.get(key) ?? 0) + v); }
    if (totals.size < 1) return undefined;
    const sorted = [...totals].sort((x, y) => y[1] - x[1]);
    const label = (k: string) => (byMonth ? mon(k) : k);
    const unit = byMonth ? 'Bulan' : group!.name;
    if (op === 'max' || op === 'min') {
      const order = op === 'max' ? sorted : [...sorted].reverse();
      const pick = order[0];
      // Equal totals are a tie, never a made-up winner.
      const tied = order.filter(([, v]) => Math.abs(v - pick[1]) < 1e-9);
      const head = tied.length > 1
        ? `${tied.length === order.length ? `Semua ${unit.toLowerCase()} seri` : `Seri ${op === 'max' ? 'tertinggi' : 'terendah'}`} untuk ${measure.name}${where}: ${tied.slice(0, 5).map(([k]) => label(k)).join(', ')} (masing-masing ${fmt(pick[1], money)}).`
        : `${unit} dengan ${measure.name} ${op === 'max' ? 'tertinggi' : 'terendah'}${where}: ${label(pick[0])} (${fmt(pick[1], money)}).`;
      const ranks = order.slice(0, 5).map(([k, v], i) => `${i + 1}. ${label(k)}: ${fmt(v, money)}`).join('\n');
      return `${head}\n\nUrutan ${op === 'max' ? 'teratas' : 'terbawah'}:\n${ranks}\n\nDihitung dari ${rowsF.length.toLocaleString('id-ID')} baris.`;
    }
    const total = sorted.reduce((s, [, v]) => s + v, 0);
    if (op === 'avg') return `Rata-rata ${measure.name} per ${unit.toLowerCase()}${where}: ${fmt(total / totals.size, money)} (${totals.size} ${unit.toLowerCase()}).`;
    return `Total ${measure.name} per ${unit.toLowerCase()}${where}:\n${sorted.map(([k, v]) => `- ${label(k)}: ${fmt(v, money)}`).join('\n')}\nTotal semua: ${fmt(total, money)}.`;
  }
  const vals = rowsF.map(val).filter((x): x is number => x !== undefined);
  if (!vals.length) return undefined;
  const s = describe(vals);
  const v = op === 'max' ? s.max : op === 'min' ? s.min : op === 'avg' ? s.mean : s.sum;
  return `${{ max: 'Nilai tertinggi', min: 'Nilai terendah', avg: 'Rata-rata', sum: 'Total' }[op]} ${measure.name}${where}: ${fmt(v, money)} (dari ${vals.length.toLocaleString('id-ID')} baris).`;
}
