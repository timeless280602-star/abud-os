// F12: walks approved folders on demand and builds the local file index (see shared/file-index.ts).
import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { LIMITS, SECRET_NAME, SKIP_DIRS, TEXT_EXT, buildIndex, type FileIndex, type FileRecord } from '../shared/file-index';

export interface WalkOptions { skip?: (path: string) => boolean; maxFiles?: number }
export async function walkFolders(roots: string[], signal: AbortSignal, onProgress?: (files: number) => void, opts: WalkOptions = {}): Promise<FileIndex> {
  const { records, skipped } = await walkRecords(roots, signal, onProgress, opts);
  return buildIndex(records, roots, skipped);
}
export async function walkRecords(roots: string[], signal: AbortSignal, onProgress?: (files: number) => void, opts: WalkOptions = {}): Promise<{ records: FileRecord[]; skipped: number }> {
  const records: FileRecord[] = [];
  const max = opts.maxFiles ?? LIMITS.files, seen = new Set<string>();
  let skipped = 0;
  const visit = async (dir: string, depth: number): Promise<void> => {
    signal.throwIfAborted();
    if (records.length >= max) { skipped++; return; }
    if (seen.has(dir) || opts.skip?.(dir)) return;
    seen.add(dir);
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { skipped++; return; }
    for (const e of entries) {
      if (records.length >= max) { skipped++; continue; }
      if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < LIMITS.depth && !SKIP_DIRS.has(e.name.toLowerCase())) await visit(full, depth + 1);
        continue;
      }
      if (!e.isFile() || SECRET_NAME.test(e.name) || opts.skip?.(full)) continue;
      try {
        const st = await lstat(full);
        const ext = extname(e.name).slice(1).toLowerCase();
        let text: string | undefined;
        if (TEXT_EXT.has(ext) && st.size <= LIMITS.textBytes) {
          const raw = await readFile(full, 'utf8');
          if (!raw.includes('\u0000')) text = raw.slice(0, LIMITS.textChars);
        }
        records.push({ path: full, name: basename(full), dir: dirname(full), ext, size: st.size, mtime: st.mtimeMs, ...(text ? { text } : {}) });
        if (records.length % 500 === 0) onProgress?.(records.length);
      } catch { skipped++; }
    }
  };
  for (const root of roots) await visit(root, 0);
  return { records, skipped };
}
