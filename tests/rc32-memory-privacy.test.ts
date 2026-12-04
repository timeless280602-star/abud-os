import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sensitiveWindows, parseExtra, privacyRefusal } from '../shared/privacy-guard';
import { HealthTracker, runProbes, healthReport, healthQuestion } from '../shared/service-health';
import { BlackBox } from '../electron/guardian';

describe('privacy guard (VIS-08)', () => {
  it('flags password managers, banking, OTP and private windows but not ordinary ones', () => {
    const hits = sensitiveWindows(['Bitwarden', 'BCA mobile - KlikBCA Individual', 'New Incognito Tab - Chrome', 'Google Authenticator', 'Dokumen.docx - Word', 'ABUD OS']);
    expect(hits.map((h) => h.why)).toEqual(['pengelola kata sandi', 'perbankan', 'jendela browser pribadi', 'aplikasi kode OTP']);
  });
  it('uses the owner extra words', () => {
    expect(parseExtra('gaji, rekam medis, x')).toEqual(['gaji', 'rekam medis']);
    expect(sensitiveWindows(['Slip Gaji Desember.pdf'], ['gaji'])[0].why).toContain('gaji');
    expect(privacyRefusal(sensitiveWindows(['1Password']))).toContain('tidak dibaca');
  });
});

describe('service heartbeat (PRO-07)', () => {
  it('reports down only after two failures and recovery once', () => {
    const t = new HealthTracker();
    expect(t.observe('groq', false)).toBeUndefined();
    expect(t.observe('groq', false)?.state).toBe('down');
    expect(t.observe('groq', false)).toBeUndefined();
    expect(t.observe('groq', true)?.state).toBe('up');
    expect(t.observe('groq', true)).toBeUndefined();
  });
  it('treats throws and hangs as failures and forgets services turned off', async () => {
    const t = new HealthTracker(1);
    const changes = await runProbes([
      { name: 'ollama', check: async () => { throw Error('x'); } },
      { name: 'mcp', check: () => new Promise(() => undefined) },
      { name: 'groq', check: async () => true },
    ], t, 30);
    expect(changes.map((c) => c.name).sort()).toEqual(['mcp', 'ollama']);
    await runProbes([{ name: 'groq', check: async () => true }], t, 30);
    expect(t.snapshot().map((r) => r.name)).toEqual(['groq']);
    expect(healthReport(t.snapshot())).toContain('Groq: jalan');
    expect(healthQuestion('cek status layanan')).toBe(true);
    expect(healthQuestion('status layanan abud?')).toBe(true);
    expect(healthQuestion('status pesanan saya')).toBe(false);
  });
});

describe('black box retention (SEC-06)', () => {
  it('keeps a bounded number of archives and continues the hash chain', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bb-'));
    const file = join(dir, 'blackbox.jsonl');
    const box = new BlackBox(file, () => new Date('2026-12-03T00:00:00Z'), 400, 2);
    for (let i = 0; i < 20; i++) box.record({ chatId: 'c', tool: 'note_create', level: 1, args: { i }, outcome: 'success', via: 'test' });
    expect(existsSync(file + '.1')).toBe(true);
    expect(existsSync(file + '.2')).toBe(true);
    expect(existsSync(file + '.3')).toBe(false);
    expect(box.files().length).toBe(3);
    expect(box.verify().ok).toBe(true);
    const lastArchived = readFileSync(file + '.1', 'utf8').trim().split('\n').at(-1)!;
    const firstCurrent = readFileSync(file, 'utf8').trim().split('\n')[0];
    expect(JSON.parse(firstCurrent).prev).toBe(JSON.parse(lastArchived).hash);
    // a fresh instance (app restart) right after rotation picks the chain up from the archive
    writeFileSync(file, '');
    const again = new BlackBox(file, undefined, 400, 2);
    expect(again.record({ chatId: 'c', tool: 'x', level: 0, args: {}, outcome: 'success', via: 't' }).prev).toBe(JSON.parse(lastArchived).hash);
  });
});

import { SyncLog } from '../electron/connect/sync';
describe('remembered facts sync to the phone (MEM-11)', () => {
  it('facts sync only to devices allowed to see them, with updates', () => {
    const s = new SyncLog();
    s.observe('fact', [{ id: 'mem:kota', data: { key: 'kota', value: 'Bandung' } }]);
    s.observe('task', [{ id: 't', data: 1 }]);
    expect(s.pull(undefined, new Set(['task'])).changes.map((c) => c.kind)).toEqual(['task']);
    const p = s.pull(undefined, new Set(['fact']));
    expect(p.changes.map((c) => c.id)).toEqual(['mem:kota']);
    s.observe('fact', [{ id: 'mem:kota', data: { key: 'kota', value: 'Jakarta' } }]);
    expect(s.pull(p, new Set(['fact'])).changes).toMatchObject([{ id: 'mem:kota', version: 2 }]);
  });
});
