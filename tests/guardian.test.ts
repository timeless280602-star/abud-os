import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { BlackBox, blackBoxReport, blackBoxCommand, shadowCommand, toolLevel, needsApproval, shadowAllows } from '../electron/guardian';
import { toolDefinitions } from '../electron/actions';

describe('access levels', () => {
  it('every ABUD tool has a known level below 4', () => {
    for (const t of toolDefinitions) expect(toolLevel(t.function.name), t.function.name).toBeLessThan(4);
  });
  it('levels follow the risk', () => {
    expect(toolLevel('current_time')).toBe(0);
    expect(toolLevel('create_note')).toBe(1);
    expect(toolLevel('open_installed_app')).toBe(2);
    expect(toolLevel('type_text')).toBe(3);
    expect(toolLevel('some_new_tool')).toBe(4);
    expect(toolLevel('skill_run', { skill: 'files', tool: 'delete_file', path: 'x' })).toBe(4);
    expect(toolLevel('skill_run', { skill: 'browser', tool: 'snapshot' })).toBe(3);
  });
  it('approval above the owner level; level 4 always asks', () => {
    expect(needsApproval(2, 3)).toBe(false);
    expect(needsApproval(3, 2)).toBe(true);
    expect(needsApproval(0, 0)).toBe(false);
    expect(needsApproval(1, 0)).toBe(true);
    expect(needsApproval(4, 3)).toBe(true);
    expect(needsApproval(4, 99)).toBe(true);
  });
  it('shadow run lets only read-only tools run', () => {
    expect(shadowAllows(0)).toBe(true);
    for (const l of [1, 2, 3, 4] as const) expect(shadowAllows(l)).toBe(false);
  });
});

describe('commands', () => {
  it.each([
    ['simulasikan: bukain spotify lalu putar lofi', 'bukain spotify lalu putar lofi'],
    ['shadow run buat reminder jam 7', 'buat reminder jam 7'],
    ['bud, coba dulu tanpa dijalankan: kirim email ke dosen', 'kirim email ke dosen'],
  ])('shadow %s', (t, want) => expect(shadowCommand(t)).toBe(want));
  it('not shadow', () => { expect(shadowCommand('simulasi monte carlo itu apa')).toBeUndefined(); expect(shadowCommand('halo')).toBeUndefined(); expect(shadowCommand('simulasi: buka spotify')).toBe('buka spotify'); });
  it.each(['black box', 'lihat black box', 'riwayat tindakan', 'apa aja yang udah kamu lakukan?'])('black box: %s', t => expect(blackBoxCommand(t)).toBe(true));
  it('ordinary text is not a black box command', () => expect(blackBoxCommand('apa itu black box pesawat')).toBe(false));
});

describe('Black Box', () => {
  const box = () => { const f = join(mkdtempSync(join(tmpdir(), 'abud-box-')), 'blackbox.jsonl'); return { f, b: new BlackBox(f) }; };
  it('records a hash chain and verifies it, also after reopening', () => {
    const { f, b } = box();
    b.record({ chatId: 'c', tool: 'create_note', level: 1, args: { title: 'x' }, outcome: 'success', via: 'cloud Abud-Combo' });
    b.record({ chatId: 'c', tool: 'open_installed_app', level: 2, args: { name: 'Spotify' }, outcome: 'unverified', via: 'cloud', approved: true });
    const again = new BlackBox(f);
    again.record({ chatId: 'c', tool: 'type_text', level: 3, args: { text: 'halo' }, outcome: 'unverified', via: 'lokal', shadow: true });
    expect(again.verify()).toEqual({ ok: true, count: 3 });
    const es = again.entries();
    expect(es[1].prev).toBe(es[0].hash);
    expect(es[2].prev).toBe(es[1].hash);
    expect(blackBoxReport(again)).toMatch(/Rantai hash utuh \(3 catatan\)/);
    expect(blackBoxReport(again)).toMatch(/simulasi/);
  });
  it('detects an edited entry', () => {
    const { f, b } = box();
    b.record({ chatId: 'c', tool: 'create_note', level: 1, args: {}, outcome: 'success', via: 'x' });
    b.record({ chatId: 'c', tool: 'set_timer', level: 1, args: {}, outcome: 'success', via: 'x' });
    writeFileSync(f, readFileSync(f, 'utf8').replace('set_timer', 'open_url'));
    expect(new BlackBox(f).verify()).toMatchObject({ ok: false, brokenAt: 1 });
    expect(blackBoxReport(new BlackBox(f))).toMatch(/rantai hash putus/);
  });
  it('detects a removed entry', () => {
    const { f, b } = box();
    for (const t of ['a', 'b', 'c']) b.record({ chatId: 'c', tool: t, level: 0, args: {}, outcome: 'success', via: 'x' });
    const lines = readFileSync(f, 'utf8').trim().split('\n'); writeFileSync(f, [lines[0], lines[2]].join('\n') + '\n');
    expect(new BlackBox(f).verify().ok).toBe(false);
  });
  it('masks credential-like arguments and caps long ones', () => {
    const { b } = box();
    expect(b.record({ chatId: 'c', tool: 'type_text', level: 3, args: { text: 'password: hunter22' }, outcome: 'x', via: 'x' }).args).toMatch(/disamarkan/);
    expect(b.record({ chatId: 'c', tool: 'create_note', level: 1, args: { body: 'x'.repeat(1000) }, outcome: 'x', via: 'x' }).args.length).toBeLessThan(310);
  });
  it('empty box says so', () => expect(blackBoxReport(box().b)).toMatch(/kosong/));
});
