/**
 * F11 ABUD Artifact Studio: every document ABUD creates (chat, templates, the studio itself) is kept
 * with its source text, so it can be previewed, edited and saved again as a new version or in
 * another format. Earlier versions are never overwritten. The list lives on this PC only.
 */
export type StudioFormat = 'docx' | 'pdf' | 'xlsx' | 'pptx' | 'md';
export interface StudioEntry {
  id: string; family: string; version: number; parentId?: string;
  title: string; format: StudioFormat; body: string; rows?: (string | number)[][];
  path: string; bytes: number; createdAt: number; origin: 'chat' | 'template' | 'studio';
}
export const STUDIO_MAX = 300;
const FORMATS = ['docx', 'pdf', 'xlsx', 'pptx', 'md'];

export function sanitizeStudio(raw: unknown): StudioEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is StudioEntry => !!e && typeof e === 'object' && typeof e.id === 'string' && typeof e.family === 'string' && Number.isInteger(e.version) && e.version > 0
    && typeof e.title === 'string' && FORMATS.includes(e.format) && typeof e.body === 'string' && typeof e.path === 'string' && Number.isFinite(e.createdAt)
    && (e.rows === undefined || (Array.isArray(e.rows) && e.rows.every((r: unknown) => Array.isArray(r)))))
    .slice(-STUDIO_MAX);
}

/** Adds a new entry. With `parentId` it becomes the next version of that document's family. */
export function addVersion(list: StudioEntry[], e: Omit<StudioEntry, 'family' | 'version'> & { parentId?: string }): { list: StudioEntry[]; entry: StudioEntry } {
  const parent = e.parentId ? list.find((x) => x.id === e.parentId) : undefined;
  const family = parent?.family ?? e.id;
  const version = parent ? Math.max(...list.filter((x) => x.family === family).map((x) => x.version)) + 1 : 1;
  const { parentId: _ignored, ...rest } = e;
  const entry: StudioEntry = { ...rest, family, version, ...(parent ? { parentId: parent.id } : {}) };
  const next = [...list, entry];
  // Past the cap, drop the oldest superseded version first; only then the oldest document.
  while (next.length > STUDIO_MAX) {
    const old = next.findIndex((x) => next.some((y) => y.family === x.family && y.version > x.version));
    next.splice(old >= 0 ? old : 0, 1);
  }
  return { list: next, entry };
}

/** One row per document family (its latest version), newest first, with how many versions exist. */
export function families(list: StudioEntry[]): (StudioEntry & { versions: number })[] {
  const latest = new Map<string, StudioEntry & { versions: number }>();
  for (const e of list) {
    const cur = latest.get(e.family);
    const versions = (cur?.versions ?? 0) + 1;
    latest.set(e.family, !cur || e.version > cur.version ? { ...e, versions } : { ...cur, versions });
  }
  return [...latest.values()].sort((a, b) => b.createdAt - a.createdAt);
}
export const history = (list: StudioEntry[], family: string) => list.filter((e) => e.family === family).sort((a, b) => b.version - a.version);

/** Preview blocks matching how documents.py lays out the body (headings, bullets, paragraphs). */
export type Block = { kind: 'h1' | 'h2' | 'bullet' | 'p'; text: string };
export function previewBlocks(body: string): Block[] {
  const out: Block[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) out.push({ kind: 'h2', text: line.slice(3) });
    else if (line.startsWith('# ')) out.push({ kind: 'h1', text: line.slice(2) });
    else if (/^[-*•] /.test(line)) out.push({ kind: 'bullet', text: line.slice(2) });
    else out.push({ kind: 'p', text: line });
  }
  return out;
}
/** Rows edited as text: one row per line, cells separated by | or tab. */
export const rowsFromText = (text: string) => text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 500).map((l) => l.split(/\s*\|\s*|\t/).slice(0, 30).map((c) => c.slice(0, 2000)));
export const rowsToText = (rows?: (string | number)[][]) => (rows ?? []).map((r) => r.join(' | ')).join('\n');
