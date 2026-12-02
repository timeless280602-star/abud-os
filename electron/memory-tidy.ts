// RC24 (roadmap MEM-09): memory consolidation without a model, so it also runs on a Mac without Ollama.
// - Old raw chat turns in a project (older than 30 days) become one short summary note per project.
// - Exact duplicate project notes/decisions/next steps keep only the newest.
// - Next steps marked done more than 90 days ago are dropped (the project log still has the decision).
// - Repeated items inside a profile field ("Minat: kopi; Kopi; kopi") are merged.
// Nothing the owner explicitly asked to remember (/memory, "ingat ya") is ever removed here.
import type { Project, ProjectEvent } from './memory/core-db';

export const TURN_DAYS = 30, DONE_NEXT_DAYS = 90, MIN_TURNS = 5;
export type TidyPlan = { remove: string[]; summaries: { projectId: string; text: string }[]; profile?: string; counts: { turns: number; duplicates: number; doneNext: number; profileItems: number } };

const STOP = new Set('yang dan di ke dari ini itu untuk dengan pada ada aku saya gue gw lu kamu abud bud tolong dong ya aja saja juga sudah udah belum mau bisa jadi apa kok sih nih deh lagi buat bikin kalau kalo atau tapi biar nanti tadi sama the a an to of in on for and is it this that please'.split(' '));
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3 && !STOP.has(w) && !/^\d+$/.test(w));
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const day = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

/** Top words of old turns, so the summary says what the project talked about. Extractive, never invented. */
export function topicWords(texts: string[], k = 8): string[] {
  const n = new Map<string, number>();
  for (const t of texts) for (const w of new Set(words(t))) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n.entries()].filter(([, c]) => c >= 2 || texts.length < 4).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k).map(([w]) => w);
}

export function dedupeProfile(profile: string): { profile: string; removed: number } {
  let removed = 0;
  const out = profile.split('\n').map(l => {
    const m = /^(\s*[-*]\s*\*\*[^*]+\*\*\s*:\s*)(.+)$/.exec(l);
    if (!m || !m[2].includes(';')) return l;
    const seen = new Set<string>(); const items: string[] = [];
    for (const it of m[2].split(/\s*;\s*/).filter(Boolean)) { const k = norm(it); if (seen.has(k)) { removed++; continue; } seen.add(k); items.push(it.trim()); }
    return m[1] + items.join('; ');
  });
  return { profile: out.join('\n'), removed };
}

export function planTidy(input: { projects: { project: Project; events: ProjectEvent[] }[]; profile: string; now?: Date }): TidyPlan {
  const now = (input.now ?? new Date()).getTime();
  const remove: string[] = [], summaries: TidyPlan['summaries'] = [];
  const counts = { turns: 0, duplicates: 0, doneNext: 0, profileItems: 0 };
  for (const { project, events } of input.projects) {
    const old = events.filter(e => e.kind === 'turn' && now - Date.parse(e.at) > TURN_DAYS * 86400000);
    if (old.length >= MIN_TURNS) {
      const sorted = [...old].sort((a, b) => a.at.localeCompare(b.at));
      const topics = topicWords(sorted.map(e => e.text));
      summaries.push({ projectId: project.id, text: `Ringkasan otomatis ${old.length} percakapan lama (${day(sorted[0].at)} – ${day(sorted[sorted.length - 1].at)})${topics.length ? ': membahas ' + topics.join(', ') : ''}. Keputusan dan langkah berikutnya tetap tersimpan utuh.` });
      remove.push(...old.map(e => e.id)); counts.turns += old.length;
    }
    const newest = new Map<string, ProjectEvent>();
    for (const e of [...events].sort((a, b) => b.at.localeCompare(a.at))) {
      if (e.kind === 'turn' || remove.includes(e.id)) continue;
      const key = e.kind + '|' + norm(e.text) + '|' + (e.resolved ? 1 : 0);
      if (newest.has(key)) { remove.push(e.id); counts.duplicates++; continue; }
      newest.set(key, e);
      if (e.kind === 'next' && e.resolved && now - Date.parse(e.at) > DONE_NEXT_DAYS * 86400000) { remove.push(e.id); counts.doneNext++; }
    }
  }
  const d = dedupeProfile(input.profile);
  counts.profileItems = d.removed;
  return { remove, summaries, ...(d.removed ? { profile: d.profile } : {}), counts };
}

export function tidyReport(p: TidyPlan, backupId?: string): string {
  const c = p.counts;
  if (!p.remove.length && !p.summaries.length && !p.profile) return 'Memori sudah rapi. Tidak ada yang perlu diringkas atau digabung.';
  const parts = [
    c.turns ? `${c.turns} percakapan proyek yang lebih tua dari ${TURN_DAYS} hari diringkas jadi ${p.summaries.length} catatan` : '',
    c.duplicates ? `${c.duplicates} catatan kembar digabung` : '',
    c.doneNext ? `${c.doneNext} langkah yang sudah selesai lebih dari ${DONE_NEXT_DAYS} hari dibuang` : '',
    c.profileItems ? `${c.profileItems} isi profil yang dobel digabung` : '',
  ].filter(Boolean);
  return 'Memori dirapikan: ' + parts.join(', ') + '. Fakta yang kamu minta diingat tidak disentuh.' + (backupId ? ` Cadangan sebelum merapikan: ${backupId} (bisa dipulihkan di Pengaturan).` : '');
}
