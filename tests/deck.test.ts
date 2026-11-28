import { describe, expect, it } from 'vitest';
import { deckCommand, extractiveDeck, keySentences, parseDeck, deckToDocument } from '../shared/deck';
import { writingKind, writingGuidance, turnGuidance } from '../shared/intel/writing';
import { articleCommand } from '../electron/article-reader';

const ARTICLE = Array.from({ length: 24 }, (_, i) => [
  `Pemerintah kota menambah ${i + 2} armada bus listrik untuk mengurangi polusi udara di pusat kota.`,
  `Warga menilai jadwal bus listrik lebih tepat waktu dibanding angkutan lama di koridor utama.`,
  `Biaya operasional bus listrik disebut turun sekitar ${10 + i} persen setelah pengisian daya malam hari.`,
][i % 3]).join(' ');

describe('deck', () => {
  it('routes PPT requests', () => {
    expect(deckCommand('bikin ppt dari https://contoh.id/berita/bus-listrik')).toEqual({ kind: 'url', url: 'https://contoh.id/berita/bus-listrik' });
    expect(deckCommand('jadikan ppt artikel tadi')).toEqual({ kind: 'previous' });
    expect(deckCommand('buatkan presentasi')).toEqual({ kind: 'previous' });
    expect(deckCommand('bikin ppt dari teks berikut: ' + ARTICLE)?.kind).toBe('text');
    expect(deckCommand('bikin ppt tentang strategi marketing')).toBeUndefined();
    expect(deckCommand('ppt itu apa sih')).toBeUndefined();
  });
  it('extractive deck only uses sentences from the article', () => {
    const d = extractiveDeck('Bus listrik', ARTICLE, 'https://contoh.id/a');
    expect(d.method).toBe('extractive');
    expect(d.slides[0].title).toBe('Ringkasan');
    expect(d.slides.at(-1)!.title).toBe('Sumber');
    for (const s of d.slides.slice(0, -1)) for (const b of s.bullets) expect(ARTICLE).toContain(b.replace(/…$/, ''));
    expect(keySentences(ARTICLE, 3)).toHaveLength(3);
  });
  it('validates model JSON and rejects junk', () => {
    const ok = parseDeck('Berikut: {"title":"Bus","slides":[{"title":"A","bullets":["x"]},{"title":"B","bullets":["y"]},{"title":"C","bullets":["z"]}]}', 'Bus', 'https://contoh.id/a');
    expect(ok?.slides.map((s) => s.title)).toEqual(['A', 'B', 'C', 'Sumber']);
    expect(parseDeck('maaf saya tidak bisa', 'Bus')).toBeUndefined();
    expect(parseDeck('{"slides":[{"title":"A","bullets":[]}]}', 'Bus')).toBeUndefined();
  });
  it('converts to document slides and a Studio body', () => {
    const doc = deckToDocument(extractiveDeck('Bus listrik', ARTICLE));
    expect(doc.slides[0].title).toBe('Bus listrik');
    expect(doc.body).toMatch(/^## Ringkasan\n- /);
  });
});

describe('writing and article phrasing', () => {
  it('detects writing requests', () => {
    expect(writingKind('tolong tuliskan artikel tentang tips hemat listrik')).toBe('artikel');
    expect(writingKind('bikinin caption ig buat promo kopi')).toBe('caption');
    expect(writingKind('apa itu artikel ilmiah')).toBeUndefined();
    expect(writingGuidance('buat artikel blog soal kopi')).toMatch(/perlu data/);
    expect(turnGuidance('jam berapa sekarang')).toBe('');
  });
  it('summarizes article links in natural phrasing', () => {
    expect(articleCommand('ringkasin artikel ini https://contoh.id/a')).toEqual({ kind: 'summarize', input: 'https://contoh.id/a' });
    expect(articleCommand('tolong rangkum https://contoh.id/a')).toEqual({ kind: 'summarize', input: 'https://contoh.id/a' });
    expect(articleCommand('bud, baca artikel dari https://contoh.id/a')).toEqual({ kind: 'read', input: 'https://contoh.id/a' });
  });
});

import { saveCommand } from '../shared/deck';
import { checkGuidance } from '../shared/intel/writing';
describe('save previous result and check-before-acting', () => {
  it('routes save requests', () => {
    expect(saveCommand('simpan yang tadi jadi word')).toEqual({ format: 'docx' });
    expect(saveCommand('tolong simpan hasilnya ke pdf')).toEqual({ format: 'pdf' });
    expect(saveCommand('jadiin markdown aja')).toEqual({ format: 'md' });
    expect(saveCommand('simpan ringkasan tadi ke google docs')).toBeUndefined();
    expect(saveCommand('cara simpan file pdf di hp')).toBeUndefined();
  });
  it('nudges only for high-stakes advice', () => {
    expect(checkGuidance('mending KPR atau ngontrak dulu?')).toMatch(/Cek dulu/);
    expect(checkGuidance('obat ini boleh diminum bareng kopi?')).toMatch(/Cek dulu/);
    expect(checkGuidance('apa itu reksa dana')).toBe('');
    expect(checkGuidance('rekomendasi film horor')).toBe('');
  });
});
