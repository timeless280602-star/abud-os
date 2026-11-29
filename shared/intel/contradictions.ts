/**
 * Deep research (roadmap P2.2): flags findings from different sources that may disagree, so the
 * owner checks them instead of reading a smooth summary. Deterministic and conservative: two
 * findings must talk about the same thing (shared content words) and then differ in a number with
 * the same unit, or one negates what the other states. It never decides who is right.
 */
export interface Claim { id: number; claim: string; quote?: string }
export interface Conflict { a: number; b: number; kind: 'number' | 'negation'; detail: string }

const STOP = new Set('yang dan atau di ke dari untuk dengan pada adalah ini itu dalam akan bisa juga lebih sangat oleh karena sebagai tersebut para the a an of to in on for and or is are was were be by with as at from that this it its'.split(' '));
const NEG = /\b(?:tidak|tak|bukan|belum|tanpa|never|not|no|none|neither|cannot|can't|isn't|aren't|doesn't|don't|won't|tidaklah)\b/i;
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !STOP.has(w) && !/^\d/.test(w) && !NEG.test(w));
const NUM = /(\d+(?:[.,]\d+)?)\s*(%|persen|percent|tahun|years?|bulan|months?|hari|days?|jam|hours?|kg|gram|g|km|m|cm|mm|gb|mb|tb|rp|usd|\$|juta|miliar|ribu|million|billion|thousand|derajat|°c|°)?/gi;

function numbers(s: string): { value: number; unit: string }[] {
  const out: { value: number; unit: string }[] = [];
  for (const m of s.matchAll(NUM)) {
    const raw = m[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.');
    const value = Number(raw); if (!Number.isFinite(value)) continue;
    // A year like 2024 is a date, not a measurement.
    if (!m[2] && /^(?:19|20)\d{2}$/.test(m[1])) continue;
    const u = (m[2] ?? '').toLowerCase().replace('persen', '%').replace('percent', '%').replace(/s$/, '');
    out.push({ value, unit: u });
  }
  return out;
}
function overlap(a: string, b: string) {
  const x = new Set(words(a)), y = new Set(words(b));
  if (!x.size || !y.size) return 0;
  let n = 0; for (const w of x) if (y.has(w)) n++;
  return n / Math.min(x.size, y.size);
}

export function findConflicts(claims: readonly Claim[]): Conflict[] {
  const out: Conflict[] = [];
  for (let i = 0; i < claims.length; i++) for (let j = i + 1; j < claims.length; j++) {
    const A = claims[i], B = claims[j];
    if (A.id === B.id) continue;
    const ta = `${A.claim} ${A.quote ?? ''}`, tb = `${B.claim} ${B.quote ?? ''}`;
    const sim = overlap(ta, tb); if (sim < 0.4) continue;
    const na = numbers(ta), nb = numbers(tb);
    const clash = na.find(x => x.unit && nb.some(y => y.unit === x.unit) && !nb.some(y => y.unit === x.unit && Math.abs(y.value - x.value) <= Math.max(Math.abs(x.value), Math.abs(y.value)) * 0.05));
    if (clash) { const other = nb.find(y => y.unit === clash.unit)!; out.push({ a: A.id, b: B.id, kind: 'number', detail: `angka berbeda: ${clash.value}${clash.unit} vs ${other.value}${other.unit}` }); continue; }
    if (sim >= 0.6 && NEG.test(A.claim) !== NEG.test(B.claim)) out.push({ a: A.id, b: B.id, kind: 'negation', detail: 'satu sumber menyangkal yang dinyatakan sumber lain' });
  }
  return out.slice(0, 5);
}

export function conflictReport(claims: readonly Claim[]): string {
  const c = findConflicts(claims);
  if (!c.length) return claims.length >= 2 ? 'Cek kontradiksi: tidak ditemukan perbedaan angka atau penyangkalan yang jelas antar temuan (pemeriksaan otomatis sederhana, bukan verifikasi).' : '';
  return 'Perlu dicek, mungkin bertentangan:\n' + c.map(x => `- [${x.a}] vs [${x.b}]: ${x.detail}`).join('\n') + '\nABUD tidak memutuskan mana yang benar; buka kedua sumber.';
}
