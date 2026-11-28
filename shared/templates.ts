/**
 * F14 Professional Template Library: built-in Indonesian work templates with named fields, filled
 * deterministically (no model call) and saved through the existing document_create tool.
 * Template packs can be imported/exported as JSON files; they are data only (no code, no links run),
 * validated strictly, and never fetched from the internet. There is no public marketplace.
 */
export type TemplateFormat = 'docx' | 'pdf' | 'md' | 'xlsx' | 'pptx';
export interface Template { id: string; name: string; category: string; format: TemplateFormat; fields: string[]; title: string; body: string; rows?: string[][] }

const T = (id: string, name: string, category: string, format: TemplateFormat, title: string, body: string, rows?: string[][]): Template =>
  ({ id, name, category, format, title, body, ...(rows ? { rows } : {}), fields: fieldsOf(title + '\n' + body + '\n' + (rows ?? []).flat().join('\n')) });

export const BUILTIN: Template[] = [
  T('surat-resmi', 'Surat resmi', 'Kantor', 'docx', 'Surat {{perihal}}', '{{kota}}, {{tanggal}}\n\nNomor: {{nomor}}\nPerihal: {{perihal}}\n\nKepada Yth.\n{{kepada}}\ndi tempat\n\nDengan hormat,\n\n{{isi}}\n\nDemikian surat ini kami sampaikan. Atas perhatian Bapak/Ibu, kami ucapkan terima kasih.\n\nHormat kami,\n\n\n{{pengirim}}\n{{jabatan}}'),
  T('notulen-rapat', 'Notulen rapat', 'Kantor', 'docx', 'Notulen {{nama_rapat}} {{tanggal}}', 'Rapat: {{nama_rapat}}\nTanggal: {{tanggal}}\nPeserta: {{peserta}}\nPemimpin rapat: {{pemimpin}}\n\nAgenda\n{{agenda}}\n\nPembahasan\n{{pembahasan}}\n\nKeputusan\n{{keputusan}}\n\nTindak lanjut (siapa, apa, kapan)\n{{tindak_lanjut}}'),
  T('laporan-mingguan', 'Laporan mingguan', 'Kantor', 'docx', 'Laporan Mingguan {{nama}} {{periode}}', 'Nama: {{nama}}\nPeriode: {{periode}}\n\nYang selesai\n{{selesai}}\n\nYang sedang dikerjakan\n{{berjalan}}\n\nKendala\n{{kendala}}\n\nRencana minggu depan\n{{rencana}}'),
  T('proposal-proyek', 'Proposal proyek', 'Bisnis', 'docx', 'Proposal {{nama_proyek}}', 'Proposal: {{nama_proyek}}\nDiajukan oleh: {{pengaju}}\nTanggal: {{tanggal}}\n\n1. Latar belakang\n{{latar_belakang}}\n\n2. Tujuan\n{{tujuan}}\n\n3. Ruang lingkup\n{{ruang_lingkup}}\n\n4. Jadwal\n{{jadwal}}\n\n5. Anggaran\n{{anggaran}}\n\n6. Risiko dan mitigasi\n{{risiko}}'),
  T('sop', 'Prosedur kerja (SOP)', 'Kantor', 'docx', 'SOP {{judul}}', 'Judul: {{judul}}\nNomor dokumen: {{nomor}}\nBerlaku sejak: {{tanggal}}\nPemilik proses: {{pemilik}}\n\nTujuan\n{{tujuan}}\n\nRuang lingkup\n{{ruang_lingkup}}\n\nLangkah-langkah\n{{langkah}}\n\nCatatan dan pengecualian\n{{catatan}}'),
  T('cv', 'Daftar riwayat hidup', 'Pribadi', 'docx', 'CV {{nama}}', '{{nama}}\n{{kontak}}\n\nRingkasan\n{{ringkasan}}\n\nPengalaman kerja\n{{pengalaman}}\n\nPendidikan\n{{pendidikan}}\n\nKeahlian\n{{keahlian}}'),
  T('rencana-belajar', 'Rencana belajar', 'Akademik', 'md', 'Rencana Belajar {{mata_kuliah}}', '# Rencana belajar: {{mata_kuliah}}\n\nTarget: {{target}}\nTenggat: {{tenggat}}\nWaktu per hari: {{waktu}}\n\n## Materi\n{{materi}}\n\n## Jadwal\n{{jadwal}}\n\n## Cara mengukur kemajuan\n{{evaluasi}}'),
  T('invoice', 'Invoice sederhana', 'Bisnis', 'xlsx', 'Invoice {{nomor}} {{klien}}', 'Invoice {{nomor}} untuk {{klien}}, tanggal {{tanggal}}, jatuh tempo {{jatuh_tempo}}.',
    [['Invoice', '{{nomor}}'], ['Klien', '{{klien}}'], ['Tanggal', '{{tanggal}}'], ['Jatuh tempo', '{{jatuh_tempo}}'], [], ['Deskripsi', 'Jumlah', 'Harga satuan', 'Subtotal'], ['{{item}}', '{{jumlah}}', '{{harga}}', ''], [], ['Rekening', '{{rekening}}']]),
  T('anggaran-bulanan', 'Anggaran bulanan', 'Pribadi', 'xlsx', 'Anggaran {{bulan}}', 'Anggaran bulan {{bulan}}.',
    [['Bulan', '{{bulan}}'], ['Pemasukan', '{{pemasukan}}'], [], ['Pos', 'Rencana', 'Realisasi'], ['Kebutuhan pokok', '', ''], ['Tagihan', '', ''], ['Transportasi', '', ''], ['Tabungan', '', ''], ['Lain-lain', '', '']]),
  T('pitch', 'Presentasi singkat', 'Bisnis', 'pptx', '{{judul}}', '{{judul}}\n{{penyaji}}\n\nMasalah\n{{masalah}}\n\nSolusi\n{{solusi}}\n\nKenapa sekarang\n{{alasan}}\n\nLangkah berikutnya\n{{langkah}}'),
];

export function fieldsOf(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\{([a-z_]{2,30})\}\}/g)].map((m) => m[1]))];
}
export const fieldLabel = (f: string) => f.replace(/_/g, ' ');

/** Fills a template. Missing fields stay visible as [isi …] so nothing is silently invented. */
export function fillTemplate(t: Template, values: Record<string, string>): { title: string; body: string; rows?: string[][]; missing: string[] } {
  const clean = (v: string) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, 4000);
  const missing = t.fields.filter((f) => !values[f]?.trim());
  const put = (s: string) => s.replace(/\{\{([a-z_]{2,30})\}\}/g, (_, f: string) => (values[f]?.trim() ? clean(values[f].trim()) : `[isi ${fieldLabel(f)}]`));
  return { title: put(t.title).slice(0, 200), body: put(t.body), ...(t.rows ? { rows: t.rows.map((r) => r.map(put)) } : {}), missing };
}

/** "/template pakai notulen-rapat; nama_rapat=Evaluasi Q3; tanggal=28 Nov" → id + values. */
export type TemplateCommand = { kind: 'list' } | { kind: 'show'; id: string } | { kind: 'use'; id: string; values: Record<string, string>; save: boolean } | { kind: 'invalid'; reason: string };
export function templateCommand(raw: string): TemplateCommand | undefined {
  const t = raw.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i, '');
  if (/^(?:\/template(?:s)?|daftar template|template apa saja\??)$/i.test(t)) return { kind: 'list' };
  const m = /^\/template\s+(lihat|pakai|simpan)\s+([a-z0-9-]{2,40})\s*(?:;\s*([\s\S]*))?$/i.exec(t);
  if (!m) return /^\/template\b/i.test(t) && !/^\/template (?:impor|ekspor)$/i.test(t) ? { kind: 'invalid', reason: 'Format: /template, /template lihat <id>, /template pakai <id>; field=isi; field=isi, atau /template simpan <id>; field=isi' } : undefined;
  const id = m[2].toLowerCase();
  if (m[1].toLowerCase() === 'lihat') return { kind: 'show', id };
  const values: Record<string, string> = {};
  for (const part of (m[3] ?? '').split(/;\s*/)) {
    if (!part.trim()) continue;
    const kv = /^([a-z_]{2,30})\s*=\s*([\s\S]+)$/i.exec(part.trim());
    if (!kv) return { kind: 'invalid', reason: `Bagian "${part.trim().slice(0, 40)}" bukan field=isi.` };
    values[kv[1].toLowerCase()] = kv[2].replace(/\\n/g, '\n');
  }
  return { kind: 'use', id, values, save: m[1].toLowerCase() === 'simpan' };
}

/** Validates an imported template pack: data only, bounded, unique ids, known formats. */
export function validatePack(input: unknown, existing: string[] = BUILTIN.map((x) => x.id)): Template[] {
  if (!input || typeof input !== 'object' || (input as { v?: unknown }).v !== 1 || !Array.isArray((input as { templates?: unknown }).templates)) throw Error('Bukan paket template ABUD (v1).');
  const list = (input as { templates: unknown[] }).templates;
  if (!list.length || list.length > 50) throw Error('Paket harus berisi 1–50 template.');
  const seen = new Set(existing), out: Template[] = [];
  for (const raw of list) {
    const x = raw as Record<string, unknown>;
    const str = (k: string, max: number) => { const v = x[k]; if (typeof v !== 'string' || !v.trim() || v.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/.test(v)) throw Error(`Template tidak valid: ${k}.`); return v; };
    const id = str('id', 40);
    if (!/^[a-z0-9-]{2,40}$/.test(id) || seen.has(id)) throw Error(`ID template "${id}" tidak valid atau sudah ada.`);
    const format = str('format', 5) as TemplateFormat;
    if (!['docx', 'pdf', 'md', 'xlsx', 'pptx'].includes(format)) throw Error(`Format "${format}" tidak didukung.`);
    const rows = x.rows === undefined ? undefined : Array.isArray(x.rows) && x.rows.length <= 200 && x.rows.every((r) => Array.isArray(r) && r.length <= 20 && r.every((c) => typeof c === 'string' && c.length <= 500)) ? x.rows as string[][] : (() => { throw Error('Baris tabel tidak valid.'); })();
    seen.add(id);
    out.push(T(id, str('name', 80), str('category', 40), format, str('title', 200), str('body', 20000), rows));
  }
  return out;
}
export const exportPack = (templates: Template[]) => ({ v: 1 as const, templates: templates.map(({ fields: _f, ...t }) => t) });
