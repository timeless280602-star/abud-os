import { describe, expect, it } from 'vitest';
import { BUILTIN, exportPack, fillTemplate, templateCommand, validatePack } from '../shared/templates';

describe('professional templates (F14)', () => {
  it('ships unique built-in templates whose fields are derived from the text', () => {
    expect(new Set(BUILTIN.map((t) => t.id)).size).toBe(BUILTIN.length);
    expect(BUILTIN.length).toBeGreaterThanOrEqual(10);
    expect(BUILTIN.find((t) => t.id === 'notulen-rapat')!.fields).toContain('tindak_lanjut');
  });
  it('fills fields and leaves missing ones visible instead of inventing them', () => {
    const t = BUILTIN.find((x) => x.id === 'surat-resmi')!;
    const r = fillTemplate(t, { perihal: 'Undangan Rapat', kepada: 'Bapak Andi', isi: 'Kami mengundang…' });
    expect(r.title).toBe('Surat Undangan Rapat');
    expect(r.body).toContain('Kepada Yth.\nBapak Andi');
    expect(r.body).toContain('[isi tanggal]');
    expect(r.missing).toEqual(expect.arrayContaining(['tanggal', 'nomor', 'pengirim']));
    const inv = fillTemplate(BUILTIN.find((x) => x.id === 'invoice')!, { nomor: 'INV-7', klien: 'PT Maju' });
    expect(inv.rows![0]).toEqual(['Invoice', 'INV-7']);
  });
  it('parses chat commands', () => {
    expect(templateCommand('/template')).toEqual({ kind: 'list' });
    expect(templateCommand('/template lihat cv')).toEqual({ kind: 'show', id: 'cv' });
    expect(templateCommand('/template pakai notulen-rapat; nama_rapat=Evaluasi Q3; tanggal=28 Nov')).toEqual({ kind: 'use', id: 'notulen-rapat', values: { nama_rapat: 'Evaluasi Q3', tanggal: '28 Nov' }, save: false });
    expect(templateCommand('/template simpan cv; nama=Bara')).toMatchObject({ kind: 'use', save: true });
    expect(templateCommand('/template pakai cv; ngawur')).toMatchObject({ kind: 'invalid' });
    expect(templateCommand('buat template sendiri')).toBeUndefined();
  });
  it('imports only valid data packs and round-trips exports', () => {
    const pack = { v: 1, templates: [{ id: 'izin-cuti', name: 'Izin cuti', category: 'Kantor', format: 'docx', title: 'Izin Cuti {{nama}}', body: 'Saya {{nama}} mengajukan cuti {{tanggal}}.' }] };
    const [t] = validatePack(pack);
    expect(t.fields).toEqual(['nama', 'tanggal']);
    expect(validatePack(exportPack([t]), [])).toEqual([t]);
    expect(() => validatePack({ v: 1, templates: [{ ...pack.templates[0], id: 'cv' }] })).toThrow(/sudah ada/);
    expect(() => validatePack({ v: 1, templates: [{ ...pack.templates[0], format: 'exe' }] })).toThrow(/tidak didukung/);
    expect(() => validatePack({ v: 2, templates: [] })).toThrow(/v1/);
    expect(() => validatePack({ v: 1, templates: [{ ...pack.templates[0], body: 'a‮b' }] })).toThrow(/body/);
  });
});
