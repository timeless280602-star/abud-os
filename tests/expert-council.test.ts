import { describe, expect, it } from 'vitest';
import { councilCommand, councilExperts, councilOptions, parsePosition, runCouncil, tally } from '../electron/expert-council';
import type { TeamPort } from '../electron/agent-team';

const reply = (text: string) => ({ text, calls: [], truncated: false });
function port(answers: string[], over: Partial<TeamPort> = {}) {
  const calls: { messages: { role: string; content: string }[]; role: string }[] = [];
  let i = 0;
  const p: TeamPort = { guard: () => {}, prepare: async () => 'qwen3:4b', infer: async (_m, messages, role) => { calls.push({ messages, role }); return reply(answers[i++] ?? 'Kesepakatan: -'); }, ...over };
  return { p, calls };
}

describe('expert council', () => {
  it('parses the command and natural alias', () => {
    expect(councilCommand('/council pakai Postgres atau SQLite?')).toEqual({ kind: 'run', question: 'pakai Postgres atau SQLite?' });
    expect(councilCommand('Bud, minta pendapat dewan ahli: pindah kerja?')).toEqual({ kind: 'run', question: 'pindah kerja?' });
    expect(councilCommand('/council')).toEqual({ kind: 'help' });
    expect(councilCommand('/council ' + 'x'.repeat(2001))).toEqual({ kind: 'invalid' });
    expect(councilCommand('council itu apa')).toBeUndefined();
  });
  it('extracts options only when the question offers them', () => {
    expect(councilOptions('Untuk aplikasi kasir lebih baik pakai Postgres atau SQLite?')).toEqual(['Postgres', 'SQLite']);
    expect(councilOptions('React, Vue atau Svelte?')).toEqual(['React', 'Vue', 'Svelte']);
    expect(councilOptions('bagaimana cara menabung yang baik?')).toEqual([]);
    expect(councilExperts('database untuk aplikasi')[2].name).toBe('Insinyur perangkat lunak');
  });
  it('malformed or off-list answers become abstentions, never guesses', () => {
    const e = councilExperts('x')[0];
    expect(parsePosition(e, 'saya pilih Postgres', ['Postgres', 'SQLite']).valid).toBe(false);
    expect(parsePosition(e, '{"pilihan":"MongoDB","alasan":["a"],"keyakinan":4}', ['Postgres', 'SQLite']).valid).toBe(false);
    expect(parsePosition(e, '{"pilihan":"Postgres","alasan":["a"]}', ['Postgres', 'SQLite']).valid).toBe(false);
    expect(parsePosition(e, 'Jawaban: {"pilihan":"postgres","alasan":["skala"],"keyakinan":9}', ['Postgres', 'SQLite'])).toMatchObject({ valid: true, choice: 'Postgres', confidence: 5 });
  });
  it('tallies votes in code, with confidence as tie-breaker and ties reported', () => {
    const e = councilExperts('x');
    const pos = (i: number, choice: string, k: number) => parsePosition(e[i], JSON.stringify({ pilihan: choice, alasan: ['a'], keyakinan: k }), ['A', 'B']);
    expect(tally([pos(0, 'A', 3), pos(1, 'B', 5), pos(2, 'A', 2)], ['A', 'B'])).toMatchObject({ leader: 'A', abstain: 0 });
    expect(tally([pos(0, 'A', 3), pos(1, 'B', 3)], ['A', 'B']).leader).toBeUndefined();
  });
  it('runs three independent experts then a moderator, and reports the vote', async () => {
    const j = (c: string, k: number) => JSON.stringify({ pilihan: c, alasan: ['alasan ' + c], risiko: 'r', keyakinan: k });
    const { p, calls } = port([j('Postgres', 4), j('SQLite', 3), j('Postgres', 5), 'Kesepakatan: Postgres untuk multi-kasir.']);
    const out = await runCouncil('aplikasi kasir pakai Postgres atau SQLite?', p);
    expect(calls).toHaveLength(4);
    // Independence: expert prompts never contain another expert's answer.
    for (const c of calls.slice(0, 3)) expect(c.messages.map((m) => m.content).join()).not.toMatch(/alasan Postgres|alasan SQLite/);
    expect(JSON.parse(calls[3].messages[1].content).hasil_suara.leader).toBe('Postgres');
    expect(calls[3].messages[0].content).toMatch(/data tidak tepercaya/);
    expect(out).toMatch(/Postgres: 2 suara \(bobot keyakinan 9\)/);
    expect(out).toMatch(/Unggul: Postgres/);
    expect(out).toMatch(/bukan verifikasi independen/);
  });
  it('refuses a cloud model, stops on revocation, and fails if no expert is usable', async () => {
    await expect(runCouncil('a atau b?', port([], { prepare: async () => 'gpt-oss:120b-cloud' }).p)).rejects.toThrow(/terverifikasi/);
    let ok = true; const f = port(['{}'], { guard: () => { if (!ok) throw Error('dicabut'); } });
    const inner = f.p.infer; f.p.infer = async (...a) => { ok = false; return inner(...a); };
    await expect(runCouncil('a atau b?', f.p)).rejects.toThrow(/dicabut/);
    expect(f.calls).toHaveLength(1);
    await expect(runCouncil('a atau b?', port(['x', 'y', 'z']).p)).rejects.toThrow(/terstruktur/);
  });
});
