import { describe, expect, it } from 'vitest';
import { depthGuidance, thinkingDirective, thinkingPlan } from '../shared/intel/thinking';
import { scoreComplexity } from '../electron/core/model-router';

const plan = (t: string, mode: 'voice' | 'text' = 'text') => thinkingPlan(t, scoreComplexity(t).tier, mode);
describe('adaptive thinking depth (F01)', () => {
  it('follows complexity when the user gives no cue', () => {
    expect(plan('halo bud').depth).toBe('quick');
    const hard = 'Bandingkan dan analisis langkah demi langkah kelebihan serta kekurangan tiga arsitektur database untuk sistem kasir multi-cabang: 1. Postgres 2. SQLite 3. MySQL, lalu hitung estimasi biaya server per bulan?';
    expect(plan(hard).depth).toBe('deep');
  });
  it('explicit cues win in both directions', () => {
    expect(plan('apa itu inflasi? pikirkan matang-matang')).toMatchObject({ depth: 'deep', explicit: true });
    const long = 'Jelaskan dan bandingkan secara lengkap sejarah, penyebab, dan dampak krisis moneter 1998 terhadap ekonomi Indonesia, lalu kaitkan dengan kebijakan sekarang. Jawab singkat saja.';
    expect(plan(long)).toMatchObject({ depth: 'quick', explicit: true });
    expect(plan('pikir dalam-dalam tapi jawab singkat').explicit).toBe(false);
  });
  it('voice stays at most balanced unless the user asks for depth', () => {
    const hard = 'Bandingkan dan analisis kelebihan serta kekurangan tiga arsitektur database untuk sistem kasir multi-cabang: 1. Postgres 2. SQLite 3. MySQL, lalu hitung estimasi biaya server per bulan dan jelaskan kenapa?';
    expect(plan(hard).depth).toBe('deep');
    expect(plan(hard, 'voice').depth).toBe('balanced');
    expect(plan('tolong pikirkan matang-matang soal ini', 'voice').depth).toBe('deep');
  });
  it('maps depth to effort, budgets and Qwen3-only switches', () => {
    const q = plan('halo'), d = plan('pikirkan matang-matang: pindah kerja atau tidak?');
    expect([q.groqEffort, q.cloudTokens, q.localScale]).toEqual(['low', 768, 0.5]);
    expect([d.groqEffort, d.cloudTokens, d.localScale]).toEqual(['medium', 2048, 1.5]);
    expect(thinkingDirective('qwen3:4b', q)).toBe(' /no_think');
    expect(thinkingDirective('qwen3:8b', d)).toBe(' /think');
    expect(thinkingDirective('llama3.2:3b', d)).toBe('');
    expect(depthGuidance(d)).toMatch(/cek ulang hitungan/);
    expect(depthGuidance(plan('jelaskan singkat bedanya RAM dan ROM untuk pemula ya, dengan contoh'))).not.toMatch(/mendalam/);
  });
});
