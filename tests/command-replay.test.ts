import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeReplay, fill, parameterize, replayCommand, replayName, ReplayStore } from '../electron/command-replay';

const tools = new Set(['create_note', 'open_url', 'web_search']);
const tmp = () => join(mkdtempSync(join(tmpdir(), 'replay-')), 'replays.json');

describe('replayCommand', () => {
  it('parses save, list, delete and run in Indonesian and slash form', () => {
    expect(replayCommand('simpan sebagai perintah belanja')).toEqual({ kind: 'save', name: 'belanja' });
    expect(replayCommand('Bud, simpan yang tadi sebagai perintah Catat Harian!')).toEqual({ kind: 'save', name: 'catat-harian' });
    expect(replayCommand('daftar perintah')).toEqual({ kind: 'list' });
    expect(replayCommand('perintah tersimpan')).toEqual({ kind: 'list' });
    expect(replayCommand('/replay')).toEqual({ kind: 'list' });
    expect(replayCommand('hapus perintah belanja')).toEqual({ kind: 'delete', name: 'belanja' });
    expect(replayCommand('jalankan perintah belanja dengan beli roti')).toEqual({ kind: 'run', name: 'belanja', values: ['beli roti'] });
    expect(replayCommand('ulangi perintah belanja pakai roti | keju')).toEqual({ kind: 'run', name: 'belanja', values: ['roti', 'keju'] });
    expect(replayCommand('/replay belanja')).toEqual({ kind: 'run', name: 'belanja', values: [] });
  });
  it('ignores normal chat, bad names and control characters', () => {
    expect(replayCommand('tolong simpenin di notes: beli susu')).toBeUndefined();
    expect(replayCommand('apa itu perintah sudo?')).toBeUndefined();
    expect(replayCommand('simpan sebagai perintah ../../etc')).toBeUndefined();
    expect(replayCommand('jalankan perintah x‮')).toBeUndefined();
    expect(replayName('A')).toBeUndefined();
    expect(replayName('Belanja Mingguan')).toBe('belanja-mingguan');
  });
});

describe('parameterize and fill', () => {
  const request = 'simpenin di notes: beli susu';
  const steps = [{ tool: 'create_note', args: { title: 'Belanja', body: 'beli susu' } }];
  it('turns words from the request into slots and fills them again', () => {
    const p = parameterize(request, steps);
    expect(p.params).toEqual(['beli susu']);
    expect(p.steps[0].args).toEqual({ title: 'Belanja', body: '{{1}}' });
    expect(fill(p, ['beli roti'])[0].args).toEqual({ title: 'Belanja', body: 'beli roti' });
    expect(fill(p, [])[0].args).toEqual({ title: 'Belanja', body: 'beli susu' });
  });
  it('rejects too many values and control characters', () => {
    const p = parameterize(request, steps);
    expect(() => fill(p, ['a', 'b'])).toThrow(/1 isian/);
    expect(() => fill(p, ['x\u0007'])).toThrow(/karakter kontrol/);
  });
  it('does not turn a filled value into a new slot (no template injection)', () => {
    const p = parameterize(request, steps);
    expect(fill(p, ['{{1}}'])[0].args.body).toBe('{{1}}');
  });
});

describe('ReplayStore', () => {
  it('saves, lists, counts runs and removes', () => {
    const file = tmp(), s = new ReplayStore(file, tools, () => new Date('2026-11-29T00:00:00Z'));
    const r = s.save('belanja', 'catat beli susu', [{ tool: 'create_note', args: { title: 'x', body: 'beli susu' } }, { tool: 'unknown_tool', args: {} }]);
    expect(r.steps.map((x) => x.tool)).toEqual(['create_note']);
    expect(s.list()).toHaveLength(1);
    s.markRun('belanja'); s.markRun('belanja');
    expect(s.get('belanja')?.runs).toBe(2);
    expect(describeReplay(s.get('belanja')!)).toMatch(/belanja: create_note · isian: 1="beli susu" · dipakai 2×/);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(s.remove('belanja')).toBe(true);
    expect(s.remove('belanja')).toBe(false);
  });
  it('refuses empty, oversized and tampered recordings', () => {
    const file = tmp(), s = new ReplayStore(file, tools);
    expect(() => s.save('kosong', 'x', [])).toThrow(/Belum ada tindakan/);
    expect(() => s.save('panjang', 'x', Array.from({ length: 9 }, () => ({ tool: 'create_note', args: {} })))).toThrow(/Maksimal 8/);
    s.save('ok', 'x', [{ tool: 'create_note', args: { title: 't' } }]);
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    raw[0].steps[0].tool = 'run_shell';
    writeFileSync(file, JSON.stringify(raw));
    expect(() => s.list()).toThrow(/tidak dikenal/);
  });
  it('limits the number of saved commands', () => {
    const s = new ReplayStore(tmp(), tools);
    for (let i = 0; i < 30; i++) s.save('p' + i, 'x', [{ tool: 'create_note', args: {} }]);
    expect(() => s.save('p30', 'x', [{ tool: 'create_note', args: {} }])).toThrow(/30 perintah/);
    expect(() => s.save('p0', 'y', [{ tool: 'create_note', args: {} }])).not.toThrow();
  });
});
