// RC32 (MEM-05): a personal knowledge graph of entities. People, places, organisations, projects and dates are
// pulled out of notes and remembered facts with fixed rules (no model, nothing leaves the device), then linked when
// they appear together. "apa yang kamu tahu tentang Budi?" answers from these links and names its sources.

export type EntityKind = 'orang' | 'tempat' | 'organisasi' | 'proyek' | 'tanggal' | 'topik';
export type Source = { id: string; title: string; body: string; at?: string };
export type Entity = { key: string; name: string; kind: EntityKind; sources: string[] };
export type Graph = { entities: Map<string, Entity>; edges: Map<string, Map<string, number>> };

// Cue words match in either case ("Pak"/"pak"); names must be capitalised and stay on one line.
const ci = (words: string) => words.split('|').map((w) => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}`).join('|');
const NAME = (max: number) => `[A-Z][\\p{L}'-]{1,20}(?:[ \\t]+[A-Z][\\p{L}'-]{1,20}){0,${max}}`;
const PERSON_CUE = new RegExp(`\\b(?:${ci('pak|bu|bapak|ibu|mas|mbak|kak|bang|om|tante|dr|prof|sdr|saudara|teman|temanku|bos|atasan|klien|client')})\\.?[ \\t]+(${NAME(2)})`, 'gu');
const PLACE_CUE = new RegExp(`\\b(?:${ci('di|ke|dari|kota|jalan|jl')})\\.?[ \\t]+(?!(?:${ci('pak|bu|bapak|ibu|mas|mbak|kak|bang|om|tante|dr|prof')})\\b|PT\\b|CV\\b)(${NAME(2)})`, 'gu');
const ORG_CUE = /\b(PT|CV|Universitas|Univ|Sekolah|SMA|SMK|SMP|Bank|Toko|Kantor|Dinas|Kementerian|Yayasan|Komunitas)\.?[ \t]+([A-Z][\p{L}&.-]{1,25}(?:[ \t]+[A-Z][\p{L}&.-]{1,25}){0,3})/gu;
const PROJECT_CUE = new RegExp(`\\b(?:${ci('proyek|project|projek|aplikasi|app')})[ \\t]+([A-Z0-9][\\p{L}\\p{N}_-]{1,30}(?:[ \\t]+[A-Z0-9][\\p{L}\\p{N}_-]{1,30}){0,2})`, 'gu');
const DATE = /\b(\d{1,2}\s+(?:jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|agu(?:stus)?|agt|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)\w*(?:\s+\d{4})?|\d{4}-\d{2}-\d{2})\b/giu;
const TOPIC = /#([\p{L}\p{N}_]{2,30})/gu;
const CAPS = /(?<![.!?]\s|^)\b([A-Z][\p{Ll}]{2,20}(?:[ \t]+[A-Z][\p{Ll}]{2,20}){0,2})\b/gmu;
const COMMON = new Set('Senin Selasa Rabu Kamis Jumat Sabtu Minggu Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember Saya Aku Kamu Dia Kami Kita Mereka Ini Itu Yang Untuk Dengan Dari Pada Dalam Hari Besok Kemarin Tolong Catatan Note Abud Bud Halo Oke Terima Kasih Indonesia'.split(' '));
const SECRET = /(?:password|kata\s*sandi|pin|otp|token|api[ _-]?key|rekening|nik)\s*[:=]/i;

const keyOf = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
function add(found: Map<string, Entity>, name: string, kind: EntityKind, source: string) {
  const clean = name.replace(/[.,;:!?)]+$/, '').trim();
  if (clean.length < 2 || clean.length > 60 || COMMON.has(clean)) return;
  const k = keyOf(clean);
  const e = found.get(k);
  if (e) { if (!e.sources.includes(source)) e.sources.push(source); if (rank(kind) > rank(e.kind)) e.kind = kind; return; }
  found.set(k, { key: k, name: clean, kind, sources: [source] });
}
// A specific cue (Pak Budi = orang) wins over the generic capitalised-word guess (topik).
const rank = (k: EntityKind) => ({ topik: 0, tanggal: 1, tempat: 2, proyek: 3, organisasi: 4, orang: 5 })[k];

/** Entities mentioned in one text. */
export function extractEntities(text: string, source = ''): Entity[] {
  const t = String(text ?? '').slice(0, 8000);
  if (SECRET.test(t)) return [];
  const found = new Map<string, Entity>();
  for (const m of t.matchAll(PERSON_CUE)) add(found, m[1], 'orang', source);
  for (const m of t.matchAll(ORG_CUE)) add(found, `${m[1]} ${m[2]}`, 'organisasi', source);
  for (const m of t.matchAll(PROJECT_CUE)) add(found, m[1], 'proyek', source);
  for (const m of t.matchAll(PLACE_CUE)) if (!found.has(keyOf(m[1]))) add(found, m[1], 'tempat', source);
  for (const m of t.matchAll(DATE)) add(found, m[1], 'tanggal', source);
  for (const m of t.matchAll(TOPIC)) add(found, m[1], 'topik', source);
  for (const m of t.matchAll(CAPS)) if (![...found.values()].some((e) => e.name.includes(m[1]) || m[1].includes(e.name)) && !/^(?:Pak|Bu|Bapak|Ibu|Mas|Mbak|Kak|Bang|Om|Tante)$/.test(m[1])) add(found, m[1], 'topik', source);
  return [...found.values()].slice(0, 40);
}

export function buildGraph(sources: Source[]): Graph {
  const entities = new Map<string, Entity>(), edges = new Map<string, Map<string, number>>();
  for (const s of sources.slice(0, 500)) {
    const here = extractEntities(`${s.title}\n${s.body}`, s.id);
    for (const e of here) {
      const cur = entities.get(e.key);
      if (cur) { if (!cur.sources.includes(s.id)) cur.sources.push(s.id); if (rank(e.kind) > rank(cur.kind)) cur.kind = e.kind; }
      else entities.set(e.key, { ...e, sources: [s.id] });
    }
    for (const a of here) for (const b of here) {
      if (a.key === b.key) continue;
      const row = edges.get(a.key) ?? new Map<string, number>();
      row.set(b.key, (row.get(b.key) ?? 0) + 1);
      edges.set(a.key, row);
    }
  }
  return { entities, edges };
}

/** "apa yang kamu tahu tentang Budi", "siapa itu Pak Budi", "/graph Budi", "hubungan Budi". */
export function graphQuestion(raw: string): string | undefined {
  const t = String(raw ?? '').trim().replace(/^(?:abud|bud)[,\s]+/i, '');
  const m = /^\/graph\s+(.{2,60})$/i.exec(t)
    ?? /^(?:apa\s+(?:yang|aja\s+yang|saja\s+yang)\s+(?:kamu|lu|lo|kau|abud)\s+(?:tahu|tau|ingat)\s+(?:tentang|soal|mengenai)|siapa\s+(?:itu|sih)|hubungan(?:nya)?|terkait\s+dengan|catatan\s+tentang)\s+(.{2,60}?)[?.!]*$/i.exec(t);
  return m ? m[1].trim() : undefined;
}

export function findEntity(g: Graph, query: string): Entity | undefined {
  const q = keyOf(query.replace(/^(?:pak|bu|bapak|ibu|mas|mbak|kak|bang)\s+/i, ''));
  if (!q) return undefined;
  const exact = g.entities.get(q) ?? [...g.entities.values()].find((e) => keyOf(e.name.replace(/^(?:pak|bu|bapak|ibu|mas|mbak|kak|bang)\s+/i, '')) === q);
  if (exact) return exact;
  return [...g.entities.values()].filter((e) => e.key.split(' ').includes(q) || e.key.startsWith(q)).sort((a, b) => b.sources.length - a.sources.length)[0];
}

const KIND_LABEL: Record<EntityKind, string> = { orang: 'orang', tempat: 'tempat', organisasi: 'organisasi', proyek: 'proyek', tanggal: 'tanggal', topik: 'topik' };
export function describeEntity(g: Graph, query: string, titles: Map<string, string>): string {
  const e = findEntity(g, query);
  if (!e) return `Belum ada catatan atau memori yang menyebut "${query}". Tambahkan catatan atau ketik "/memory set ${query} | ..." supaya ABUD ingat.`;
  const related = [...(g.edges.get(e.key)?.entries() ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([k, n]) => { const x = g.entities.get(k)!; return `- ${x.name} (${KIND_LABEL[x.kind]}, ${n}× bersama)`; });
  const src = e.sources.slice(0, 6).map((id) => `- ${titles.get(id) ?? id}`);
  return `${e.name} · ${KIND_LABEL[e.kind]} · disebut di ${e.sources.length} catatan/memori.\n\nSering muncul bersama:\n${related.join('\n') || '- (belum ada)'}\n\nSumber:\n${src.join('\n')}\n\nHubungan ini dari kata yang muncul bersama di catatanmu, bukan kesimpulan AI.`;
}
