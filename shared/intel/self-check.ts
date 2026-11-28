/**
 * Self-correction: a deterministic review of a finished answer before it is saved.
 *
 * It checks only what can be checked without another model call, so it adds no latency or cost:
 * - arithmetic written as "a op b = c" (recomputed),
 * - first-person claims of having performed an action when no tool succeeded this turn,
 * - links that did not come from the user or from a tool result in this turn,
 * - an English answer to a clearly Indonesian question.
 * Findings are appended as a visible correction note; the original text is never silently rewritten.
 */
export type IssueKind = 'arithmetic' | 'action_claim' | 'unsourced_link' | 'language';
export interface Issue { kind: IssueKind; detail: string }
export interface Review { issues: Issue[]; note: string }
export interface ReviewInput { question: string; answer: string; toolsSucceeded: number; sources?: string }

/** Parses "1.234,5", "1,234.5", "2,5", "12.000" (Indonesian thousands) and "3.14". Returns all plausible readings. */
export function readNumber(raw: string): number[] {
  const s = raw.replace(/\s/g, '');
  if (!/^-?\d[\d.,]*$/.test(s)) return [];
  const out = new Set<number>();
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ',';
    out.add(Number(s.split(dec === '.' ? ',' : '.').join('').replace(dec, '.')));
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) out.add(Number(s.split(sep).join('')));
    if (s.split(sep).length === 2) out.add(Number(s.replace(sep, '.')));
  } else out.add(Number(s));
  return [...out].filter(Number.isFinite);
}

const OP = /^(?:[+\-*/×x:÷])$/;
function evaluate(nums: number[], ops: string[]): number | undefined {
  // Multiplication/division before addition/subtraction; no parentheses.
  const v = [nums[0]], o: string[] = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i], n = nums[i + 1];
    if (op === '*' || op === '×' || op === 'x') v[v.length - 1] *= n;
    else if (op === '/' || op === ':' || op === '÷') { if (n === 0) return undefined; v[v.length - 1] /= n; }
    else { v.push(op === '-' ? -n : n); o.push(op); }
  }
  return v.reduce((a, b) => a + b, 0);
}
const close = (a: number, b: number, shown: string) => {
  const decimals = (shown.split(/[.,]/).pop() ?? '').length;
  const tol = Math.max(Math.abs(a) * 0.005, decimals && decimals < 3 ? 0.5 * 10 ** -decimals : 1e-9);
  return Math.abs(a - b) <= tol;
};
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString('id-ID') : n.toLocaleString('id-ID', { maximumFractionDigits: 4 }));

/** Finds "a op b (op c…) = r" with r wrong under every reading of the numbers. */
export function checkArithmetic(text: string): Issue[] {
  const issues: Issue[] = [];
  const re = /(?<![\d.,:/-])(-?\d[\d.,]*(?:\s*[+\-*/×x:÷]\s*\d[\d.,]*)+)\s*=\s*(-?\d[\d.,]*\d|-?\d)(?![\d:/-])/g;
  for (const m of text.matchAll(re)) {
    const tokens = m[1].match(/\d[\d.,]*|[+\-*/×x:÷]/g) ?? [];
    if (m[1].trim().startsWith('-')) continue; // leading sign: ambiguous with list dashes; skip
    const nums: string[] = [], ops: string[] = [];
    tokens.forEach((t, i) => (i % 2 ? ops : nums).push(t));
    if (ops.length !== nums.length - 1 || !ops.every((o) => OP.test(o))) continue;
    // "10:30" style times or ratios without spaces are not arithmetic.
    if (/\d:\d/.test(m[1])) continue;
    const readings = nums.map(readNumber);
    if (readings.some((r) => !r.length)) continue;
    const results = readNumber(m[2]);
    if (!results.length) continue;
    // Try the consistent readings (all numbers read the same way) and the first reading of each.
    const candidates = new Set<number>();
    for (const pick of [0, 1]) {
      const v = evaluate(readings.map((r) => r[Math.min(pick, r.length - 1)]), ops);
      if (v !== undefined) candidates.add(v);
    }
    if (!candidates.size) continue;
    if ([...candidates].some((c) => results.some((r) => close(c, r, m[2])))) continue;
    issues.push({ kind: 'arithmetic', detail: `${m[1].replace(/\s+/g, ' ').trim()} = ${fmt([...candidates][0])}, bukan ${m[2]}` });
  }
  return issues.slice(0, 3);
}

const ACTION_CLAIM = /\b(?:(?:saya|aku|gue|gw|abud)\s+(?:sudah|telah|udah)\s+|(?:sudah|telah|udah)\s+(?:saya|aku|gue|gw)\s+|berhasil\s+(?:saya\s+)?)(?:me|meng|meny|mem|men|di)?(?:nyalakan|matikan|mematikan|buka|membuka|kunci|mengunci|kirim|mengirim|simpan|menyimpan|hapus|menghapus|jalankan|menjalankan|pasang|memasang|setel|atur|mengatur|install|instal|unduh|download|jadwalkan|menjadwalkan)\b|\bI(?:'ve| have)\s+(?:turned|switched|sent|saved|deleted|opened|locked|unlocked|installed|scheduled|created)\b/i;

export function checkActionClaim(answer: string, toolsSucceeded: number): Issue[] {
  if (toolsSucceeded > 0) return [];
  const m = ACTION_CLAIM.exec(answer);
  return m ? [{ kind: 'action_claim', detail: `"${m[0].trim()}", padahal tidak ada tindakan yang dijalankan pada giliran ini` }] : [];
}

const URL = /\bhttps?:\/\/[^\s<>()"'\]]+/gi;
const bareUrl = (u: string) => u.replace(/[.,;:!?)]+$/, '').replace(/\/+$/, '').toLowerCase();
export function checkLinks(answer: string, question: string, sources = ''): Issue[] {
  const known = new Set([...(question + '\n' + sources).matchAll(URL)].map((m) => bareUrl(m[0])));
  const host = (u: string) => { try { return new globalThis.URL(u).host; } catch { return ''; } };
  const knownHosts = new Set([...known].map(host));
  const unsourced = [...new Set([...answer.matchAll(URL)].map((m) => bareUrl(m[0])))].filter((u) => !known.has(u) && !knownHosts.has(host(u)));
  return unsourced.length ? [{ kind: 'unsourced_link', detail: unsourced.slice(0, 3).join(', ') }] : [];
}

const ID_WORDS = new Set('yang dan di ke dari untuk dengan tidak ini itu apa bagaimana kenapa mengapa saya aku kamu gue lo tolong bisa jelaskan buat bikin cara berapa sudah belum ada adalah atau jika kalau karena juga hari jam mau minta'.split(' '));
const EN_WORDS = new Set('the and of to in is are for with that this it you your can be on as an by from or not have has will would should which what how why'.split(' '));
const ratio = (t: string, set: Set<string>) => { const w = t.toLowerCase().match(/[a-z']+/g) ?? []; return w.length ? w.filter((x) => set.has(x)).length / w.length : 0; };
export function checkLanguage(question: string, answer: string): Issue[] {
  const qWords = question.match(/[a-z']+/gi)?.length ?? 0, aWords = answer.match(/[a-z']+/gi)?.length ?? 0;
  if (qWords < 4 || aWords < 25) return [];
  if (/\b(?:english|inggris|translate|terjemah)/i.test(question)) return [];
  const qId = ratio(question, ID_WORDS), qEn = ratio(question, EN_WORDS), aId = ratio(answer, ID_WORDS), aEn = ratio(answer, EN_WORDS);
  return qId >= 0.15 && qId > qEn * 2 && aEn >= 0.15 && aEn > aId * 3 ? [{ kind: 'language', detail: 'pertanyaan berbahasa Indonesia, jawaban berbahasa Inggris' }] : [];
}

const LABEL: Record<IssueKind, string> = {
  arithmetic: 'Hitungan dikoreksi', action_claim: 'Tidak ada tindakan yang dijalankan',
  unsourced_link: 'Tautan tidak berasal dari sumber yang dibaca ABUD, periksa sebelum dibuka', language: 'Bahasa jawaban tidak sesuai',
};
export function reviewAnswer(r: ReviewInput): Review {
  const issues = [
    ...checkArithmetic(r.answer),
    ...checkActionClaim(r.answer, r.toolsSucceeded),
    ...checkLinks(r.answer, r.question, r.sources),
    ...checkLanguage(r.question, r.answer),
  ];
  const note = issues.length ? '\n\n— Koreksi ABUD (cek otomatis):\n' + issues.map((i) => `• ${LABEL[i.kind]}: ${i.detail}.`).join('\n') : '';
  return { issues, note };
}
