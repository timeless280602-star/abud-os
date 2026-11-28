import { useEffect, useMemo, useState } from 'react';
import type { API } from '../shared/contracts';
import { previewBlocks, rowsFromText, rowsToText, type StudioEntry, type StudioFormat } from '../shared/studio';

type Family = StudioEntry & { versions: number };
const FORMAT_LABEL: Record<StudioFormat, string> = { docx: 'Word (.docx)', pdf: 'PDF', xlsx: 'Excel (.xlsx)', pptx: 'PowerPoint (.pptx)', md: 'Markdown (.md)' };
const ORIGIN: Record<StudioEntry['origin'], string> = { chat: 'dari chat', template: 'dari template', studio: 'dari studio' };
const when = (t: number) => new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
type Draft = { parentId?: string; title: string; format: StudioFormat; body: string; rows: string };
const blank: Draft = { title: '', format: 'docx', body: '', rows: '' };

/** F11: every document ABUD made, with preview, editing and versions. Saving always makes a new file. */
export function StudioPanel({ api }: { api: API }) {
  const [docs, setDocs] = useState<Family[]>([]);
  const [ready, setReady] = useState(true);
  const [selected, setSelected] = useState<string>();
  const [versions, setVersions] = useState<StudioEntry[]>([]);
  const [draft, setDraft] = useState<Draft>(blank);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [working, setWorking] = useState(false);

  const load = async () => { const r = await api.call<{ documents: Family[]; ready: boolean }>('studioList'); setDocs(r.documents); setReady(r.ready); };
  useEffect(() => { void load().catch((e) => setError(String(e?.message ?? e))); }, []);
  useEffect(() => api.subscribe((e) => { if (e.type === 'changed') void load().catch(() => {}); }), []);
  const open = async (e: StudioEntry) => {
    setSelected(e.family); setNote(''); setError('');
    setDraft({ parentId: e.id, title: e.title, format: e.format, body: e.body, rows: rowsToText(e.rows) });
    setVersions(await api.call<StudioEntry[]>('studioHistory', e.family));
  };
  const run = async (fn: () => Promise<void>) => { setWorking(true); setError(''); setNote(''); try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); } };
  const save = () => run(async () => {
    const rows = draft.format === 'xlsx' ? rowsFromText(draft.rows) : undefined;
    const e = await api.call<StudioEntry>('studioSave', { ...(draft.parentId ? { parentId: draft.parentId } : {}), format: draft.format, title: draft.title.trim(), body: draft.body, ...(rows ? { rows } : {}) });
    await load(); await open(e);
    setNote(`Tersimpan sebagai versi ${e.version} (${FORMAT_LABEL[e.format]}).`);
  });
  const blocks = useMemo(() => previewBlocks(draft.body), [draft.body]);
  const current = versions.find((v) => v.id === draft.parentId);

  return (
    <section className="panel studio-panel">
      <header><h2>STUDIO DOKUMEN</h2><span>{docs.length} dokumen</span></header>
      <div className="studio-layout">
        <nav className="studio-list" aria-label="Dokumen">
          <button type="button" onClick={() => { setSelected(undefined); setVersions([]); setDraft(blank); setNote(''); }}>Dokumen baru</button>
          {docs.length === 0 && <p className="help">Belum ada dokumen. Minta ABUD membuat dokumen di chat, pakai /template simpan, atau mulai di sini.</p>}
          <ul>
            {docs.map((d) => (
              <li key={d.family}>
                <button type="button" aria-pressed={selected === d.family} onClick={() => void open(d)}>
                  <strong dir="auto">{d.title}</strong>
                  <small>{FORMAT_LABEL[d.format]} · v{d.version}{d.versions > 1 ? ` dari ${d.versions}` : ''} · {ORIGIN[d.origin]}</small>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="studio-editor">
          {!ready && <p className="error">Menyimpan dokumen butuh Tools, Skill Files dan Skill Documents aktif di Pengaturan → Skills.</p>}
          <div className="row">
            <label>Judul<input value={draft.title} maxLength={200} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <label>Format<select value={draft.format} onChange={(e) => setDraft({ ...draft, format: e.target.value as StudioFormat })}>
              {(Object.keys(FORMAT_LABEL) as StudioFormat[]).map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
            </select></label>
          </div>
          {draft.format === 'xlsx'
            ? <label>Tabel (satu baris per baris, pisahkan kolom dengan |)<textarea rows={12} value={draft.rows} onChange={(e) => setDraft({ ...draft, rows: e.target.value })} /></label>
            : <label>Isi (# judul, ## subjudul, - poin)<textarea rows={14} value={draft.body} maxLength={50000} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>}
          <div className="row">
            <button disabled={working || !ready || !draft.title.trim()} onClick={() => void save()}>{draft.parentId ? 'Simpan versi baru' : 'Buat dokumen'}</button>
            {current && <>
              <button type="button" disabled={working} onClick={() => void run(async () => { await api.call('studioOpen', current.id); })}>Buka file</button>
              <button type="button" disabled={working} onClick={() => void run(async () => { await api.call('studioReveal', current.id); })}>Tampilkan di folder</button>
              <button type="button" className="link" disabled={working} onClick={() => void run(async () => { await api.call('studioForget', current.id); setSelected(undefined); setVersions([]); setDraft(blank); await load(); setNote('Dihapus dari daftar studio. File di disk tidak dihapus.'); })}>Hapus dari studio</button>
            </>}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {note && <p role="status">{note}</p>}
          {draft.format !== 'xlsx' && (
            <article className="studio-preview" aria-label="Pratinjau">
              <h1 dir="auto">{draft.title || 'Tanpa judul'}</h1>
              {blocks.map((b, i) => b.kind === 'h1' ? <h2 key={i} dir="auto">{b.text}</h2> : b.kind === 'h2' ? <h3 key={i} dir="auto">{b.text}</h3> : b.kind === 'bullet' ? <p key={i} className="bullet" dir="auto">• {b.text}</p> : <p key={i} dir="auto">{b.text}</p>)}
            </article>
          )}
          {draft.format === 'xlsx' && draft.rows.trim() && (
            <div className="studio-preview table" aria-label="Pratinjau tabel">
              <table><tbody>{rowsFromText(draft.rows).slice(0, 50).map((r, i) => <tr key={i}>{r.map((c, j) => i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>)}</tr>)}</tbody></table>
            </div>
          )}
          {versions.length > 0 && (
            <div className="studio-versions">
              <h3>Versi</h3>
              <ul>{versions.map((v) => (
                <li key={v.id}>
                  <button type="button" className="link" aria-current={v.id === draft.parentId} onClick={() => void open(v)}>v{v.version} · {FORMAT_LABEL[v.format]} · {when(v.createdAt)}</button>
                </li>))}</ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
