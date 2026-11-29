import { describe, expect, it } from 'vitest';
import { normalizeCommand } from '../shared/colloquial';
import { replayCommand } from '../electron/command-replay';
import { siteRequest, parseMonitorRequest } from '../shared/monitor';
import { ghostCommand } from '../electron/ghost';
import { contextCommand } from '../shared/context-mode';
import { forgeCommand } from '../electron/forge';
import { miniCommand } from '../electron/mini-window';

/**
 * Roadmap P1.2 eval: everyday phrasing (slang, particles, "tolong … dong") must reach the same local
 * commands, and ordinary chat must NOT trigger them. Each row: text, parser, expected kind ('none' = no command).
 */
type P = (t: string) => unknown;
const kind = (r: unknown) => (r === undefined || r === false ? 'none' : r === true ? 'yes' : typeof r === 'string' ? r : (r as { kind: string }).kind);
const CASES: [string, P, string][] = [
  // Command Replay
  ['simpen yang barusan jadi perintah belanja', replayCommand, 'save'],
  ['tolong simpan langkah tadi sebagai perintah belanja', replayCommand, 'save'],
  ['jadikan perintah belanja', replayCommand, 'save'],
  ['bud, simpenin ini jadi perintah laporan-pagi dong', replayCommand, 'save'],
  ['jalanin perintah belanja pakai beli roti', replayCommand, 'run'],
  ['ulangin perintah belanja ya', replayCommand, 'run'],
  ['perintah apa aja yang udah disimpan?', replayCommand, 'list'],
  ['hapusin perintah belanja', replayCommand, 'delete'],
  ['jalankan spotify', replayCommand, 'none'],
  ['simpan file ini di desktop', replayCommand, 'none'],
  // SENTINEL
  ['pantau website tokoku.com ya', siteRequest, 'site'],
  ['tolong awasin situs tokoku.com tiap 10 menit', siteRequest, 'site'],
  ['pantau tokoku.com', siteRequest, 'site'],
  ['monitor https://tokoku.com/health', siteRequest, 'site'],
  ['kabarin kalo tokoku.com down', siteRequest, 'site'],
  ['kasih tahu saya kalau api.tokoku.id tidak bisa diakses', siteRequest, 'site'],
  ['pantau folder Downloads, kabari kalau ada file PDF baru', siteRequest, 'none'],
  ['kabarin kalau sudah sampai rumah', siteRequest, 'none'],
  ['pantau terus harga bitcoin', siteRequest, 'none'],
  ['kabari kalau RAM di bawah 2 GB', parseMonitorRequest, 'ram'],
  // GHOST MODE
  ['nyalain mode hantu', ghostCommand, 'on'],
  ['putusin internet abud', ghostCommand, 'on'],
  ['abud jangan pakai internet', ghostCommand, 'on'],
  ['offline aja', ghostCommand, 'on'],
  ['matiin mode hantu dong', ghostCommand, 'off'],
  ['nyalain internet lagi', ghostCommand, 'off'],
  ['internetnya lemot banget', ghostCommand, 'none'],
  ['apa itu mode hantu?', ghostCommand, 'none'],
  // CONTEXT SWITCH
  ['lagi rapat nih', contextCommand, 'enter'],
  ['mau main game', contextCommand, 'enter'],
  ['gw mau fokus kerja', contextCommand, 'enter'],
  ['aku mau meeting', contextCommand, 'enter'],
  ['rapatnya udah selesai', contextCommand, 'exit'],
  ['udah selesai main game', contextCommand, 'exit'],
  ['balik normal', contextCommand, 'exit'],
  ['rapat jam berapa besok?', contextCommand, 'none'],
  ['game apa yang bagus?', contextCommand, 'none'],
  ['mode gelap', contextCommand, 'none'],
  // FORGE
  ['bikinin skill buat nulis caption instagram', forgeCommand, 'draft'],
  ['tolong buatin skill baru untuk cek typo dong', forgeCommand, 'draft'],
  ['pasang skill tadi ya', forgeCommand, 'install'],
  ['pasangin skill ini', forgeCommand, 'install'],
  ['skill apa saja yang ada?', forgeCommand, 'none'],
  ['buatin catatan belanja', forgeCommand, 'none'],
  // Mini mode
  ['kecilin abud', miniCommand, 'yes'],
  ['bud, mode mini dong', miniCommand, 'yes'],
  ['bikin jendela kecil', miniCommand, 'none'],
];

describe('free phrasing reaches local commands (P1.2)', () => {
  it.each(CASES)('%s', (text, parse, want) => { expect(kind(parse(text))).toBe(want); });
  it('covers at least 45 phrasings, with negatives', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(45);
    expect(CASES.filter((c) => c[2] === 'none').length).toBeGreaterThanOrEqual(12);
  });
});

describe('normalizeCommand', () => {
  it('maps slang and strips politeness without touching what the owner typed', () => {
    expect(normalizeCommand('Bud, tolong jalanin perintah belanja dong!')).toBe('jalankan perintah belanja');
    expect(normalizeCommand('simpen yang barusan')).toBe('simpan yang tadi');
    expect(normalizeCommand('pantau Tokoku.com/Status ya')).toBe('pantau Tokoku.com/Status');
    expect(normalizeCommand('perintah aku-pagi')).toBe('perintah aku-pagi');
  });
  it('keeps run values exactly as typed', () => {
    expect(replayCommand('jalanin perintah belanja pakai Beli Roti gak pakai gula')).toEqual({ kind: 'run', name: 'belanja', values: ['Beli Roti gak pakai gula'] });
  });
});
