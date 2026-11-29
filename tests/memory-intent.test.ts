import { describe, expect, it } from 'vitest';
import { memoryIntent, factKey, identityFact } from '../shared/memory-intent';
import { conversationWire, dialogueHistory } from '../electron/conversation-core';

describe('long-term memory from natural speech', () => {
  it('stores what the owner asks to remember, and self-introductions', () => {
    expect(memoryIntent('ingat ya, aku alergi udang')).toEqual({ kind: 'remember', fact: 'aku alergi udang', auto: false });
    expect(memoryIntent('tolong ingat bahwa kantor gue di Kuningan')).toMatchObject({ kind: 'remember', fact: 'kantor gue di Kuningan' });
    expect(memoryIntent('nama saya Bara')).toEqual({ kind: 'remember', fact: 'nama saya Bara', auto: true });
    expect(memoryIntent('panggil aku Bos')).toMatchObject({ kind: 'remember', auto: true });
    expect(factKey('nama saya Bara')).toBe('nama');
    expect(identityFact(factKey('aku alergi udang'))).toBe(true);
  });
  it('leaves reminders, normal chat and questions alone', () => {
    expect(memoryIntent('ingetin gue meeting jam 8 malam')).toBeUndefined();
    expect(memoryIntent('ingatkan aku minum obat jam 9')).toBeUndefined();
    expect(memoryIntent('kenapa langit biru')).toBeUndefined();
    expect(memoryIntent('saya lagi capek')).toBeUndefined();
  });
  it('answers recall and forget requests', () => {
    expect(memoryIntent('apa aja yang kamu ingat tentang aku?')).toEqual({ kind: 'recall', query: '' });
    expect(memoryIntent('kamu ingat gak alergi aku?')).toMatchObject({ kind: 'recall' });
    expect(memoryIntent('lupakan soal alergi udang')).toEqual({ kind: 'forget', query: 'alergi udang' });
  });
  it('sends remembered facts and the running conversation to the dialogue model', () => {
    const wire = conversationWire('aku boleh makan apa malam ini?', [], undefined, 'casual', 'balanced', 'text', [], ['aku alergi udang']);
    expect(JSON.parse(wire[1].content!).ownerMemory).toEqual(['aku alergi udang']);
    const turn = (u: string, a: string, cloud = true) => [{ role: 'user' as const, content: u, cloudChat: cloud }, { role: 'assistant' as const, content: a, cloudChat: cloud }];
    // A local result in between (e.g. an agenda answer) no longer erases earlier turns.
    const h = [...turn('jelasin bronkoskopi', 'Bronkoskopi adalah ...'), ...turn('catat agenda', 'Pengingat tersimpan', false), ...turn('lanjut', 'oke')];
    expect(dialogueHistory(h, false).map((m) => m.content)).toEqual(['jelasin bronkoskopi', 'Bronkoskopi adalah ...', 'lanjut', 'oke']);
  });
});

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersonalMemory, preferenceContext } from '../electron/personal-memory';
describe('memory survives a restart', () => {
  it('a fact saved by one app instance is recalled by the next one', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'abud-mem-')), 'personal-memory.bin');
    const vault = { available: () => true, encrypt: (s: string) => Buffer.from(s).reverse(), decrypt: (b: Buffer) => Buffer.from(b).reverse().toString() };
    const first = new PersonalMemory(file, vault);
    for (const t of ['nama saya Bara', 'ingat ya, aku alergi udang']) { const m = memoryIntent(t); if (m?.kind === 'remember') first.set(factKey(m.fact), m.fact); }
    const restarted = new PersonalMemory(file, vault);
    expect(restarted.list().map((x) => x.value).sort()).toEqual(['aku alergi udang', 'nama saya Bara']);
    expect(JSON.parse(preferenceContext(restarted.list(), 'makan malam pakai udang boleh?'))[0].value).toBe('aku alergi udang');
  });
});
