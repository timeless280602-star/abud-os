import { describe, expect, it } from 'vitest';
import { explainCommand, decisionTrail, explainTrail } from '../electron/core/cortex';

describe('CORTEX explainer', () => {
  it.each(['kenapa tadi pakai cloud?', 'kenapa pake model itu', 'why did you use groq', 'jejak keputusan', 'jelasin routing tadi', 'bud, mengapa kamu memilih ollama?'])('command: %s', t => expect(explainCommand(t)).toBe(true));
  it.each(['kenapa langit biru', 'pakai cloud apa yang bagus', 'halo'])('not a command: %s', t => expect(explainCommand(t)).toBe(false));
  const act = [
    { at: '2026-11-29T10:00:05Z', label: 'Percakapan', status: 'success', detail: '9Router Abud-Combo · 900 ms' },
    { at: '2026-11-29T10:00:03Z', label: 'Agen cloud', status: 'success', detail: '4 tool dikirim: create_note' },
    { at: '2026-11-29T10:00:02Z', label: 'create_note', status: 'success', detail: 'Tool mengembalikan hasil.' },
    { at: '2026-11-29T10:00:01Z', label: 'Semantic routing', status: 'failed', detail: 'Classifier Groq gagal' },
    { at: '2026-11-29T09:00:00Z', label: 'Percakapan', status: 'success', detail: 'old turn' },
  ];
  it('takes only routing entries in the window, oldest first', () => {
    const t = decisionTrail(act, '2026-11-29T10:00:00Z', '2026-11-29T10:00:10Z');
    expect(t.map(x => x.label)).toEqual(['Semantic routing', 'Agen cloud', 'Percakapan']);
    const text = explainTrail(t);
    expect(text).toMatch(/Pahami maksud \(gagal\)/);
    expect(text).toMatch(/Agen cloud: 4 tool/);
    expect(text).not.toMatch(/old turn/);
  });
  it('honest when there is no trail', () => expect(explainTrail([])).toMatch(/belum punya jejak/));
});
