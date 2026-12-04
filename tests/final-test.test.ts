import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseChecklist, forPlatform, progress, nextStep, scrubSecrets, buildProblemReport, loadResults, stepId, reportFileName } from '../shared/final-test';
import { FinalTestStore, blackBoxTail, writeProblemReport } from '../electron/final-test';

const md = readFileSync(join(__dirname, '..', 'docs', 'final', 'DAFTAR_TES_AKHIR_BARA.md'), 'utf8');
const fake = (prefix: string, n: number) => prefix + 'A1b2C3d4E5'.repeat(Math.ceil(n / 10)).slice(0, n);

describe('RC35 Asisten Uji Akhir: checklist parsing', () => {
  const all = parseChecklist(md);
  it('reads every section of the real list as steps', () => {
    expect(all.length).toBeGreaterThan(25);
    expect(all.every((s) => s.steps.length > 0)).toBe(true);
    expect(all.reduce((n, s) => n + s.steps.length, 0)).toBeGreaterThan(120);
    const rc34 = all.find((s) => s.title.startsWith('RC28'))!;
    expect(rc34.steps.find((t) => t.text.startsWith('Pengaturan → Skills'))?.group).toBe('Mac');
    expect(rc34.steps.find((t) => t.text.startsWith('Pengaturan → Skills'))?.platform).toBe('mac');
    expect(rc34.steps.some((t) => t.text.startsWith('Masih butuh'))).toBe(false);
  });
  it('ids are stable and unique', () => {
    const ids = all.flatMap((s) => s.steps.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(parseChecklist(md).flatMap((s) => s.steps.map((t) => t.id))).toEqual(ids);
    expect(stepId('a', 'x  y')).toBe(stepId('a', 'x y'));
  });
  it('a note line joins its step', () => {
    const s = parseChecklist('## A\n1. buka\nCatatan: ini lanjutan\n\nParagraf sendiri yang panjang sekali dan berakhir titik.\n');
    expect(s[0].steps).toHaveLength(2);
    expect(s[0].steps[0].text).toBe('buka Catatan: ini lanjutan');
  });
  it('filters by platform', () => {
    const mac = forPlatform(all, 'darwin').flatMap((s) => s.steps);
    const win = forPlatform(all, 'win32').flatMap((s) => s.steps);
    expect(mac.some((t) => t.platform === 'windows')).toBe(false);
    expect(win.some((t) => t.platform === 'mac')).toBe(false);
    expect(mac.some((t) => t.platform === 'mac')).toBe(true);
  });
  it('progress and next step', () => {
    const s = parseChecklist('## A\n1. satu\n2. dua\n## B\n- [ ] tiga\n');
    const r = { [s[0].steps[0].id]: { status: 'ok' as const, note: '', at: 'x', text: 'satu', section: 'A' } };
    expect(progress(s, r)).toMatchObject({ total: 3, ok: 1, left: 2, percent: 33 });
    expect(nextStep(s, r)?.step.text).toBe('dua');
  });
});

describe('RC35 Laporan Masalah never carries secrets', () => {
  const groq = fake('gsk_', 40);
  it('scrubs keys, tokens, email, phone', () => {
    const t = scrubSecrets(`key ${groq} Bearer ${fake('', 30)} token=abc12345 email bara@contoh.com hp 0812-3456-7890 bot ${'1234567'}:${fake('', 35)}`, []);
    expect(t).not.toContain(groq);
    expect(t).not.toContain('bara@contoh.com');
    expect(t).not.toContain('3456-7890');
    expect(t).not.toContain('abc12345');
    expect(t).toContain('[kunci disamarkan]');
  });
  it('removes known secret values even if they look harmless', () => {
    expect(scrubSecrets('router key rahasia99 ok', ['rahasia99'])).toBe('router key [kunci disamarkan] ok');
  });
  it('builds a report with failures and only safe settings', () => {
    const txt = buildProblemReport({
      version: '1.0.0-rc.35', platform: 'darwin', arch: 'x64', osRelease: '21.3.0', ramGB: 8, freeRamGB: 2, cpu: 'Intel i5',
      settings: { groqFreeChat: true, routerUrl: 'http://x', ollamaModel: 'qwen3:4b', notes: 'very private text' },
      activity: [{ at: '2026-12-04', label: 'Chat', status: 'error', detail: 'gagal pakai ' + groq }],
      blackBox: ['a open_app L1 success via chat'], health: 'Groq: jalan',
      results: { abc1234: { status: 'fail', note: 'Safari tidak terbuka', at: 'now', text: 'bukain Safari', section: '2. Bug Mac' } },
    }, [groq]);
    expect(txt).toContain('macOS 21.3.0');
    expect(txt).toContain('GAGAL [abc1234] 2. Bug Mac → bukain Safari');
    expect(txt).toContain('Safari tidak terbuka');
    expect(txt).toContain('groqFreeChat: true');
    expect(txt).not.toContain('very private text');
    expect(txt).not.toContain(groq);
  });
});

describe('RC35 final test store', () => {
  const dir = mkdtempSync(join(tmpdir(), 'abud-final-'));
  it('saves, removes and resets answers in an owner-only file', () => {
    const st = new FinalTestStore(join(dir, 'final-test.json'));
    expect(st.get()).toEqual({});
    st.set('abc1234', { status: 'fail', note: 'x', at: 't', text: 'langkah', section: 'S' });
    expect(new FinalTestStore(join(dir, 'final-test.json')).get().abc1234.status).toBe('fail');
    if (process.platform !== 'win32') expect(statSync(join(dir, 'final-test.json')).mode & 0o077).toBe(0);
    expect(() => st.set('../x', null)).toThrow();
    expect(st.set('abc1234', null)).toEqual({});
    st.set('zz1', { status: 'ok', note: '', at: 't', text: 'a', section: 'b' });
    expect(st.reset()).toEqual({});
  });
  it('ignores a damaged results file', () => {
    expect(loadResults('{bad')).toEqual({});
    expect(loadResults(JSON.stringify({ ok1: { status: 'weird' }, ok2: { status: 'ok', note: '', at: '', text: '', section: '' } }))).toHaveProperty('ok2');
  });
  it('writes the report file and reads the black box tail', () => {
    writeFileSync(join(dir, 'bb.jsonl'), JSON.stringify({ at: 'T', tool: 'open_app', level: 1, outcome: 'success', via: 'chat' }) + '\nrusak\n');
    expect(blackBoxTail(join(dir, 'bb.jsonl'))).toEqual(['T open_app L1 success via chat', '(baris rusak)']);
    const out = writeProblemReport(dir, { version: 'v', platform: 'win32', arch: 'x64', osRelease: '10', ramGB: 16, freeRamGB: 8, cpu: 'c', settings: {}, activity: [], results: {} }, [], new Date(2026, 11, 4, 9, 5));
    expect(out.path.endsWith(reportFileName(new Date(2026, 11, 4, 9, 5)))).toBe(true);
    expect(readFileSync(out.path, 'utf8')).toContain('Windows 10');
  });
});
