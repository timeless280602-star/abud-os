/**
 * F12 Universal File Intelligence: a local, on-demand index of the folders the owner approved
 * (Settings → Skills). Built only when asked ("indeks file saya", the Rebuild button), never in the
 * background; nothing leaves the PC. Names, folders and dates are indexed for every file; the text of
 * small plain-text files (notes, Markdown, CSV, code, logs) is indexed too. Search ranks by how well
 * the words match the file name, its folder and its text, and shows a short snippet.
 */
export interface FileRecord { path: string; name: string; dir: string; ext: string; size: number; mtime: number; text?: string }
export interface IndexedFile extends FileRecord { terms: Record<string, number> }
export interface FileIndex { v: 1; builtAt: number; roots: string[]; files: IndexedFile[]; skipped: number }
export interface FileHit { path: string; name: string; dir: string; ext: string; size: number; mtime: number; score: number; snippet?: string }

export const TEXT_EXT = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'log', 'ini', 'yaml', 'yml', 'xml', 'html', 'htm', 'ts', 'tsx', 'js', 'jsx', 'py', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'php', 'rb', 'sql', 'sh', 'ps1', 'bat']);
export const LIMITS = { files: 20_000, textBytes: 256 * 1024, textChars: 20_000, storedChars: 1_500, depth: 8, termsPerFile: 400 };
export const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '__pycache__', '$recycle.bin', 'system volume information', 'appdata', '.cache', 'dist', 'build', 'out', '.venv', 'venv']);
/** Never index files that commonly hold secrets, even inside an approved folder. */
export const SECRET_NAME = /(^\.env(\..*)?$|^id_(rsa|ed25519|ecdsa)|\.(pem|key|p12|pfx|kdbx|keychain)$|credentials|secret|password|token)/i;

const STOP = new Set(['dan', 'yang', 'di', 'ke', 'dari', 'untuk', 'dengan', 'atau', 'ini', 'itu', 'the', 'and', 'of', 'to', 'in', 'a', 'an', 'for', 'file', 'dokumen', 'tentang', 'soal', 'yg']);
/** Lower-cases, splits words, folds simple Indonesian/English plurals, drops stop words. */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g) ?? [])
    .filter((w) => (w.length > 1 || /\d/.test(w)) && w.length < 40 && !STOP.has(w))
    .map((w) => w.replace(/(?<=[a-z]{4})(nya|kan|an|s)$/, ''));
}
function termCounts(rec: FileRecord): Record<string, number> {
  const counts = new Map<string, number>();
  for (const w of tokenize(rec.text ?? '')) counts.set(w, (counts.get(w) ?? 0) + 1);
  return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]).slice(0, LIMITS.termsPerFile));
}
export function buildIndex(records: FileRecord[], roots: string[], skipped = 0, now = Date.now(), max = LIMITS.files): FileIndex {
  const files = records.slice(0, max).map((r) => ({ ...r, ...(r.text ? { text: r.text.slice(0, LIMITS.storedChars) } : {}), terms: termCounts({ ...r, text: r.text?.slice(0, LIMITS.textChars) }) }));
  return { v: 1, builtAt: now, roots, files, skipped: skipped + Math.max(0, records.length - max) };
}

export interface SearchQuery { words: string[]; ext?: string[]; since?: number }
const EXT_WORDS: Record<string, string[]> = { pdf: ['pdf'], word: ['doc', 'docx'], excel: ['xls', 'xlsx', 'csv'], spreadsheet: ['xls', 'xlsx', 'csv'], powerpoint: ['ppt', 'pptx'], presentasi: ['ppt', 'pptx'], gambar: ['png', 'jpg', 'jpeg', 'gif', 'webp'], foto: ['png', 'jpg', 'jpeg', 'heic', 'webp'], catatan: ['txt', 'md'], markdown: ['md'] };
const DAY = 86_400_000;
/** "pdf tentang pajak minggu lalu" → words [pajak], ext [pdf], since 14 days. */
export function parseQuery(text: string, now = Date.now()): SearchQuery {
  let t = ' ' + text.toLowerCase() + ' ';
  let since: number | undefined;
  const ranges: [RegExp, number][] = [[/ hari ini /, 1], [/ kemarin /, 2], [/ (minggu|pekan) (ini|lalu) /, 14], [/ bulan (ini|lalu) /, 62], [/ tahun (ini|lalu) /, 400]];
  for (const [re, days] of ranges) if (re.test(t)) { since = now - days * DAY; t = t.replace(re, ' '); }
  const ext = new Set<string>();
  for (const [word, list] of Object.entries(EXT_WORDS)) if (new RegExp(` ${word} `).test(t)) { list.forEach((e) => ext.add(e)); t = t.replace(new RegExp(` ${word} `, 'g'), ' '); }
  for (const m of t.matchAll(/ \.?(docx?|xlsx?|pptx?|pdf|txt|md|csv|png|jpe?g) /g)) ext.add(m[1]);
  t = t.replace(/ \.?(docx?|xlsx?|pptx?|pdf|txt|md|csv|png|jpe?g) /g, ' ');
  return { words: tokenize(t.replace(/\b(cari|carikan|temukan|tolong|semua|saya|aku|gue|punya|ada|mana|dimana|yang|terbaru|baru)\b/g, ' ')), ...(ext.size ? { ext: [...ext] } : {}), ...(since ? { since } : {}) };
}

function snippetOf(text: string | undefined, words: string[]): string | undefined {
  if (!text || !words.length) return undefined;
  const lower = text.toLowerCase();
  let at = -1;
  for (const w of words) { at = lower.search(new RegExp('\\b' + w.replace(/[^a-z0-9]/g, ''))); if (at >= 0) break; }
  if (at < 0) return undefined;
  const start = Math.max(0, at - 60);
  return (start ? '…' : '') + text.slice(start, at + 120).replace(/\s+/g, ' ').trim() + (at + 120 < text.length ? '…' : '');
}
export function search(index: FileIndex, q: SearchQuery, limit = 10): FileHit[] {
  const hits: FileHit[] = [];
  for (const f of index.files) {
    if (q.ext && !q.ext.includes(f.ext)) continue;
    if (q.since && f.mtime < q.since) continue;
    const name = tokenize(f.name.replace(/\.[^.]+$/, '')), dir = tokenize(f.dir.split(/[\\/]/).slice(-3).join(' '));
    let score = 0, matched = 0;
    for (const w of q.words) {
      const inName = name.some((x) => x === w || x.startsWith(w)), inDir = dir.some((x) => x === w), inText = f.terms[w] ?? 0;
      if (inName || inDir || inText) matched++;
      score += (inName ? 10 : 0) + (inDir ? 2 : 0) + (inText ? Math.min(6, 3 + Math.log2(inText)) : 0);
    }
    if (q.words.length && matched < Math.ceil(q.words.length / 2)) continue;
    if (!q.words.length) score = 1;
    score += Math.max(0, 1 - (Date.now() - f.mtime) / (365 * DAY)); // newer files win ties
    hits.push({ path: f.path, name: f.name, dir: f.dir, ext: f.ext, size: f.size, mtime: f.mtime, score: Math.round(score * 100) / 100, ...(snippetOf(f.text, q.words) ? { snippet: snippetOf(f.text, q.words) } : {}) });
  }
  return hits.sort((a, b) => b.score - a.score || b.mtime - a.mtime).slice(0, limit);
}

export type FileCommand = { kind: 'build' } | { kind: 'search'; query: string } | { kind: 'status' };
export function fileCommand(text: string): FileCommand | undefined {
  const t = text.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i, '').replace(/[.!?]+$/, '');
  if (/^(?:\/file indeks|\/indeks file|(?:buat|perbarui|update|bangun) (?:ulang )?indeks file(?: saya| aku)?|indeks(?:kan)? (?:semua )?file(?: saya| aku)?)$/i.test(t)) return { kind: 'build' };
  if (/^(?:\/file status|status indeks file)$/i.test(t)) return { kind: 'status' };
  const m = /^(?:\/file(?: cari)?|\/cari-file|(?:tolong )?(?:cari(?:kan)?|temukan) file|file (?:apa saja )?(?:yang )?(?:berisi|tentang|soal))\s+(.{2,200})$/i.exec(t);
  return m ? { kind: 'search', query: m[1].trim() } : undefined;
}

const size = (b: number) => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB';
export function formatHits(hits: FileHit[], q: SearchQuery, index: FileIndex): string {
  const age = Math.round((Date.now() - index.builtAt) / 60000);
  const head = `Indeks dibuat ${age < 1 ? 'barusan' : age < 120 ? age + ' menit lalu' : Math.round(age / 60) + ' jam lalu'} dari ${index.files.length.toLocaleString('id-ID')} file.`;
  if (!hits.length) return `Tidak ada file yang cocok${q.words.length ? ' dengan "' + q.words.join(' ') + '"' : ''}${q.ext ? ' (' + q.ext.join('/') + ')' : ''}.\n${head} Kalau file baru saja dibuat, perbarui dulu: "perbarui indeks file".`;
  return [`Ketemu ${hits.length} file:`, '', ...hits.map((h, i) => `${i + 1}. ${h.name} (${size(h.size)}, diubah ${new Date(h.mtime).toLocaleDateString('id-ID', { dateStyle: 'medium' })})\n   ${h.dir}${h.snippet ? '\n   "' + h.snippet + '"' : ''}`), '', head].join('\n');
}
