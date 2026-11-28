import { describe, expect, it } from 'vitest';
import { formatReport, sanitize, summarize, usageCommand, type UsageEntry } from '../shared/usage';

const now = new Date(2026, 10, 28, 15, 0).getTime();
const e = (over: Partial<UsageEntry>): UsageEntry => ({ at: now - 1000, provider: 'groq', model: 'openai/gpt-oss-20b', input: 100, output: 50, ms: 800, ...over });
describe('usage ledger (F25)', () => {
  it('sums today, the week and per model; money cost is always Rp0', () => {
    const r = summarize([e({}), e({ cached: 60 }), e({ provider: 'ollama', model: 'qwen3:4b', ms: 4000 }), e({ at: now - 3 * 86_400_000 }), e({ at: now - 9 * 86_400_000 })], now);
    expect(r.today).toMatchObject({ calls: 3, input: 300, output: 150, cached: 60 });
    expect(r.week.calls).toBe(4);
    expect(r.byProvider.groq.calls).toBe(3);
    expect(r.cloudShare).toBe(0.75);
    expect(r.byModel[0]).toMatchObject({ model: 'openai/gpt-oss-20b', provider: 'groq' });
    expect(r.costRupiah).toBe(0);
    expect(formatReport(r)).toMatch(/Biaya: Rp0/);
  });
  it('gives suggestions only from real signals and flags estimates', () => {
    const many = Array.from({ length: 12 }, (_, i) => e({ at: now - i * 1000, truncated: i < 3 }));
    const r = summarize([...many, e({ provider: 'ollama', estimated: true })], now, { tokensRemaining: 500 }, true);
    expect(r.tips.join(' ')).toMatch(/Sisa token Groq/);
    expect(r.tips.join(' ')).toMatch(/cache/);
    expect(r.tips.join(' ')).toMatch(/terpotong/);
    expect(r.tips.join(' ')).toMatch(/1 panggilan tidak melaporkan/);
    expect(summarize([e({})], now).tips).toEqual([]);
  });
  it('drops malformed and old entries when loading', () => {
    expect(sanitize([e({}), { at: 'x' }, e({ provider: 'openai' as never }), e({ at: now - 40 * 86_400_000 }), e({ input: -1 })], now)).toHaveLength(1);
    expect(sanitize('nope', now)).toEqual([]);
  });
  it('recognises plain questions about usage', () => {
    for (const t of ['/biaya', 'pemakaian AI hari ini', 'berapa pemakaian token minggu ini?', 'cek sisa kuota groq', 'abud, /usage']) expect(usageCommand(t), t).toBe(true);
    expect(usageCommand('berapa biaya listrik bulan ini')).toBe(false);
  });
});
