import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AbudMemory,
  WorkingMemoryStreamFilter,
  acceptWorkingMemory,
  extractUserFacts,
  extractWorkingMemoryTags,
  mergeField,
  readField,
  recall,
  recallBlock,
  recallTerms,
  removeWorkingMemoryTags,
  threadHistory,
  DEFAULT_WORKING_MEMORY_TEMPLATE,
  type RecallThread,
} from '../electron/memory';

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'abud-mem-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

// XOR "vault" standing in for Electron safeStorage.
const vault = { available: () => true, encrypt: (s: string) => Buffer.from(Buffer.from(s).map(b => b ^ 0x5a)), decrypt: (b: Buffer) => Buffer.from(b.map(x => x ^ 0x5a)).toString() };

describe('working memory tags', () => {
  it('extracts and strips tags without regex, keeps the visible answer', () => {
    const reply = 'Halo Bara!\n<working_memory># Profil\n- **Nama**: Bara\n- **Lokasi**: Bandung</working_memory>';
    expect(extractWorkingMemoryTags(reply)).toHaveLength(1);
    expect(removeWorkingMemoryTags(reply)).toBe('Halo Bara!');
    expect(removeWorkingMemoryTags('a <working_memory>never closed')).toBe('a');
  });

  it('stream filter never shows a tag, even split across deltas', () => {
    const f = new WorkingMemoryStreamFilter();
    const chunks = ['Siap ', 'Bos <work', 'ing_mem', 'ory>- **Nama**: X</work', 'ing_memory> selesai', ' <w'];
    const shown = chunks.map(c => f.push(c)).join('') + f.flush();
    expect(shown).toBe('Siap Bos  selesai <w');
    expect(shown).not.toContain('Nama');
  });

  it('rejects empty template echoes, free text and secrets', () => {
    expect(acceptWorkingMemory(DEFAULT_WORKING_MEMORY_TEMPLATE)).toBeUndefined();
    expect(acceptWorkingMemory('cuma teks bebas')).toBeUndefined();
    expect(acceptWorkingMemory('- **Nama**: Bara\n- **Fakta**: api_key=sk-proj-abcdefghijklmnop1234')).toBeUndefined();
    expect(acceptWorkingMemory('- **Nama**: Bara\n- **Lokasi**: Bandung')).toContain('Bandung');
  });

  it('merges list fields without duplicates', () => {
    let p = mergeField('', 'Minat', 'kopi');
    p = mergeField(p, 'Minat', 'Kopi');
    p = mergeField(p, 'Minat', 'motor');
    expect(readField(p, 'Minat')).toBe('kopi; motor');
    expect(readField(mergeField(p, 'Nama', 'Bara'), 'Nama')).toBe('Bara');
  });
});

describe('fact extraction from the user message', () => {
  it('reads durable facts inside ordinary sentences', () => {
    expect(extractUserFacts('btw nama saya bara, tolong bantu bikin jadwal')).toContainEqual({ field: 'Nama', value: 'Bara' });
    expect(extractUserFacts('Aku tinggal di Bandung sekarang')).toContainEqual({ field: 'Lokasi', value: 'Bandung sekarang' });
    expect(extractUserFacts('nama saya bukan Dewi')).toEqual([]);
    expect(extractUserFacts('aku tinggal di bukan Jakarta lagi')).toEqual([]);
    expect(extractUserFacts('kalau saya pakai bahasa arab, balas pakai bahasa arab ya')).toContainEqual({ field: 'Bahasa', value: 'arab' });
  });
  it('ignores questions, negations and secrets', () => {
    expect(extractUserFacts('siapa nama saya?')).toEqual([]);
    expect(extractUserFacts('jangan ingat password=hunter2')).toEqual([]);
    expect(extractUserFacts('bukan, nama saya bukan itu')).toEqual([]);
  });
});

describe('semantic recall without Ollama', () => {
  const threads: RecallThread[] = [
    {
      id: 'a',
      title: 'Liburan',
      updated: '2026-11-01T00:00:00Z',
      messages: [
        { role: 'user', content: 'Aku mau liburan ke Lombok bulan Desember', at: '2026-11-01T10:00:00Z' },
        { role: 'assistant', content: 'Desember itu musim hujan di Lombok, siapkan jas hujan.', at: '2026-11-01T10:00:05Z' },
        { role: 'user', content: 'Budgetnya 5 juta', at: '2026-11-01T10:01:00Z' },
        { role: 'assistant', content: 'Cukup untuk 4 hari dengan homestay.', at: '2026-11-01T10:01:05Z' },
      ],
    },
    {
      id: 'b',
      title: 'Kerja',
      updated: '2026-11-02T00:00:00Z',
      messages: [
        { role: 'user', content: 'Bikinin email ke klien soal invoice', at: '2026-11-02T09:00:00Z' },
        { role: 'assistant', content: 'Ini drafnya.', at: '2026-11-02T09:00:05Z' },
      ],
    },
  ];
  it('stems Indonesian clitics', () => {
    expect(recallTerms('liburannya budgetnya')).toEqual(['liburan', 'budget']);
  });
  it('returns the hit with its neighbours (messageRange)', async () => {
    const hits = await recall(threads, 'jadi liburan ke Lombok budgetnya berapa ya?', { topK: 1, messageRange: 1 });
    expect(hits[0].threadId).toBe('a');
    expect(hits[0].messages.length).toBeGreaterThanOrEqual(2);
    expect(recallBlock(hits)).toContain('Lombok');
  });
  it('excludes what is already in the prompt history', async () => {
    const hits = await recall(threads, 'invoice klien', { excludeRecentOf: { threadId: 'b', count: 2 } });
    expect(hits.find(h => h.threadId === 'b')).toBeUndefined();
  });
  it('fuses an optional embedder and survives its failure', async () => {
    const broken = async () => {
      throw Error('offline');
    };
    expect((await recall(threads, 'Lombok', { embedder: broken }))[0].threadId).toBe('a');
    const fake = async (texts: string[]) => texts.map(t => (/lombok|liburan|pantai/i.test(t) ? [1, 0] : [0, 1]));
    expect((await recall(threads, 'liburan ke pantai', { embedder: fake }))[0].threadId).toBe('a');
  });
});

describe('thread history', () => {
  it('skips a local tool turn instead of dropping everything before it', () => {
    const h = threadHistory([
      { role: 'user', content: 'nama kucingku Oyen' },
      { role: 'assistant', content: 'Lucu!' },
      { role: 'user', content: 'cek RAM' },
      { role: 'assistant', content: 'ABUD_LOCAL_RESULT_V1 {...}' },
      { role: 'user', content: 'tadi nama kucingku siapa?' },
      { role: 'assistant', content: 'Oyen.' },
    ]);
    expect(h.map(m => m.content)).toEqual(['nama kucingku Oyen', 'Lucu!', 'tadi nama kucingku siapa?', 'Oyen.']);
  });
  it('respects the token budget', () => {
    const long = Array.from({ length: 30 }, (_, i) => [{ role: 'user' as const, content: 'x'.repeat(400) + i }, { role: 'assistant' as const, content: 'y'.repeat(400) }]).flat();
    const h = threadHistory(long, { tokenBudget: 1000 });
    expect(h.length).toBe(8);
    expect(h.at(-2)?.content.endsWith("29")).toBe(true);
  });
});

describe('AbudMemory persistence across restart', () => {
  it('a fact told in one session is in the next session context after restart', async () => {
    const first = new AbudMemory(dir, vault);
    expect(first.observeUser('oh iya, aku kerja sebagai desainer grafis di Jakarta')).toBe(true);
    const shown = first.absorbReply('Keren!\n<working_memory># Profil Pengguna\n- **Nama**: Bara\n- **Pekerjaan**: desainer grafis\n- **Minat**: kopi</working_memory>');
    expect(shown).toBe('Keren!');

    // "Restart": a brand-new instance reading the same folder.
    const second = new AbudMemory(dir, vault);
    const ctx = await second.context({ query: 'halo, apa kabar?' });
    expect(ctx).toContain('Bara');
    expect(ctx).toContain('desainer grafis');
    expect(second.profileLines()).toContain('Minat: kopi');
    // Encrypted at rest when a vault exists.
    expect(readFileSync(join(dir, 'working-memory.bin')).toString()).not.toContain('Bara');
  });

  it('works without OS encryption and without Ollama', async () => {
    const m = new AbudMemory(dir, { available: () => false, encrypt: () => Buffer.alloc(0), decrypt: () => '' });
    m.observeUser('nama saya Dewi');
    const threads: RecallThread[] = [{ id: 't1', title: 'Resep', updated: '2026-11-03T00:00:00Z', messages: [{ role: 'user', content: 'resep rendang padang', at: '2026-11-03T00:00:00Z' }, { role: 'assistant', content: 'Pakai santan kental.', at: '2026-11-03T00:00:01Z' }] }];
    const ctx = await new AbudMemory(dir).context({ query: 'rendang kemarin pakai apa?', threads, threadId: 'now' });
    expect(ctx).toContain('Dewi');
    expect(ctx).toContain('santan');
  });

  it('forget and clear remove profile data; a corrupt file does not crash', async () => {
    const m = new AbudMemory(dir, vault);
    m.observeUser('aku suka kopi');
    m.observeUser('aku suka motor');
    expect(m.forget('kopi')).toBe(1);
    expect(m.profileLines()).toContain('Minat: motor');
    expect(m.clear()).toBeGreaterThan(0);
    expect(new AbudMemory(dir, vault).profile()).toBe('');
    writeFileSync(join(dir, 'working-memory.bin'), 'garbage');
    expect(new AbudMemory(dir, vault).profile()).toBe('');
  });
});

describe('wiring helpers', () => {
  it('"apa yang kamu ingat tentang aku" is a local recall request', async () => {
    const { memoryIntent } = await import('../shared/memory-intent');
    expect(memoryIntent('apa yang kamu ingat tentang aku?')).toEqual({ kind: 'recall', query: '' });
    expect(memoryIntent('lupakan semua tentang aku')).toMatchObject({ kind: 'forget' });
  });
  it('remember() keeps an explicit fact even without OS encryption', () => {
    const m = new AbudMemory(dir);
    expect(m.remember('aku alergi udang')).toBe(true);
    expect(new AbudMemory(dir).profileLines()).toContain('Fakta: aku alergi udang');
  });
});
