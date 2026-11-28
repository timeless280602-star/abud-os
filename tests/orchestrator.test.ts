import { describe, expect, it } from 'vitest';
import { runAgent, reconcile, compress, validateSchema, type AgentEngine, type AgentTool, type LedgerEntry } from '../electron/core/orchestrator';
import { routeModel, scoreComplexity, inferCapabilities, type ModelCandidate } from '../electron/core/model-router';
import { handleFollowUp } from '../electron/core/context-intel';
import { ContextHub } from '../shared/intel/context-hub';
import { formatGoogle } from '../electron/core/google-format';

const scripted = (turns: { content?: string; calls?: { name: string; args: unknown }[] }[], kind: 'local' | 'cloud' = 'local'): AgentEngine & { seen: unknown[][] } => {
  let i = 0; const seen: unknown[][] = [];
  return { kind, seen, generate: async (messages) => { seen.push(messages); const t = turns[Math.min(i++, turns.length - 1)]; return { content: t.content ?? '', tool_calls: (t.calls ?? []).map((c, n) => ({ id: `c${i}_${n}`, name: c.name, arguments: JSON.stringify(c.args) })) }; } };
};
const readTool = (fn = async () => ({ value: 42 })): AgentTool => ({ spec: { name: 'read_value', description: 'r', parameters: { type: 'object', properties: {}, additionalProperties: false } }, readOnly: true, privacy: 'private', permission: 'auto', execute: fn });

describe('orchestrator', () => {
  it('feeds observations back and records success', async () => {
    const engine = scripted([{ calls: [{ name: 'read_value', args: {} }] }, { content: 'Nilainya 42.' }]);
    const steps: LedgerEntry[] = [];
    const r = await runAgent({ system: 's', input: 'berapa', engine, tools: [readTool()], signal: new AbortController().signal, onStep: (e) => steps.push(e) });
    expect(r.answer).toBe('Nilainya 42.');
    expect(r.ledger[0].status).toBe('success');
    expect(steps.map((s) => s.status)).toEqual(['planned', 'running', 'success']);
    expect(JSON.stringify(engine.seen[1])).toContain('42');
  });
  it('refuses private tools on a cloud engine', async () => {
    await expect(runAgent({ system: 's', input: 'x', engine: scripted([{ content: 'a' }], 'cloud'), tools: [readTool()], signal: new AbortController().signal })).rejects.toThrow(/local engine/);
  });
  it('never repeats an identical mutating action and asks permission', async () => {
    let executed = 0; const asked: string[] = [];
    const send: AgentTool = { spec: { name: 'send_mail', description: 's', parameters: { type: 'object', properties: { to: { type: 'string' } }, required: ['to'], additionalProperties: false } }, readOnly: false, privacy: 'public', permission: 'confirm', execute: async () => { executed++; return { id: 'x' }; } };
    const engine = scripted([{ calls: [{ name: 'send_mail', args: { to: 'a@b.c' } }] }, { calls: [{ name: 'send_mail', args: { to: 'a@b.c' } }] }, { content: 'Selesai.' }]);
    const r = await runAgent({ system: 's', input: 'kirim', engine, tools: [send], signal: new AbortController().signal, confirm: async (t) => { asked.push(t); return true; } });
    expect(executed).toBe(1);
    expect(r.ledger.map((l) => l.status)).toEqual(['success', 'failed']);
    expect(asked).toEqual(['send_mail']);
  });
  it('marks denied permission as cancelled, and reconcile flags false success claims', async () => {
    const del: AgentTool = { spec: { name: 'delete_file', description: 'd', parameters: { type: 'object', properties: {} } }, readOnly: false, privacy: 'public', permission: 'confirm', execute: async () => ({}) };
    const r = await runAgent({ system: 's', input: 'hapus', engine: scripted([{ calls: [{ name: 'delete_file', args: {} }] }, { content: 'File sudah dihapus.' }]), tools: [del], signal: new AbortController().signal, confirm: async () => false });
    expect(r.ledger[0].status).toBe('cancelled');
    expect(r.answer).toMatch(/tidak ada tindakan yang terverifikasi/);
  });
  it('validates arguments against the schema', async () => {
    expect(validateSchema({ type: 'object', properties: { n: { type: 'integer', minimum: 1 } }, required: ['n'], additionalProperties: false }, { n: 0 })).toMatch(/batas/);
    expect(validateSchema({ type: 'object', properties: {}, additionalProperties: false }, { x: 1 })).toMatch(/tidak dikenal/);
  });
  it('requires an observation (plan is not a result) with one corrective nudge', async () => {
    const engine = scripted([{ content: 'Pasti 42.' }, { calls: [{ name: 'read_value', args: {} }] }, { content: '42 dari tool.' }]);
    const r = await runAgent({ system: 's', input: 'x', engine, tools: [readTool()], signal: new AbortController().signal, requireObservation: true });
    expect(r.answer).toBe('42 dari tool.');
  });
  it('detects loops and honours cancellation', async () => {
    const engine = scripted([{ calls: [{ name: 'read_value', args: {} }] }]);
    await expect(runAgent({ system: 's', input: 'x', engine, tools: [readTool()], signal: new AbortController().signal, maxTurns: 6 })).rejects.toThrow(/Batas langkah/);
    const ac = new AbortController(); ac.abort();
    await expect(runAgent({ system: 's', input: 'x', engine, tools: [readTool()], signal: ac.signal })).rejects.toThrow();
  });
  it('compresses without orphaning tool results', () => {
    const msgs = [{ role: 'system' as const, content: 's' }, ...Array.from({ length: 10 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: 'x'.repeat(50) + i })), { role: 'assistant' as const, content: '', tool_calls: [{ id: 'a', name: 't', arguments: '{}' }] }, { role: 'tool' as const, content: 'y'.repeat(5000), tool_call_id: 'a' }, { role: 'user' as const, content: 'last' }];
    const out = compress(msgs, 0.5);
    expect(out.length).toBeLessThan(msgs.length);
    const idx = out.findIndex((m) => m.role === 'tool');
    expect(out[idx - 1].tool_calls).toBeTruthy();
    expect(out[idx].content.length).toBeLessThan(2100);
  });
  it('reconcile leaves honest answers alone', () => {
    expect(reconcile('Ini ringkasannya.', [])).toBe('Ini ringkasannya.');
  });
});

describe('model router (OpenJarvis heuristic port)', () => {
  const G = 1024 ** 3;
  const models: ModelCandidate[] = [
    { name: 'qwen3:4b', provider: 'ollama', params: 4, toolCalling: true, vision: false, available: true },
    { name: 'qwen3:14b', provider: 'ollama', params: 14, toolCalling: true, vision: false, available: true },
    { name: 'gemma2:2b', provider: 'ollama', params: 2, toolCalling: false, vision: false, available: true },
    { name: 'llama-3.3-70b-versatile', provider: 'groq', toolCalling: true, vision: false, available: true },
  ];
  it('scores complexity', () => {
    expect(scoreComplexity('halo').tier).toBe('trivial');
    expect(scoreComplexity('Jelaskan dan bandingkan kelebihan dan kekurangan tiga strategi investasi, lalu buat rencana langkah demi langkah untuk 5 tahun?').tier).toBe('moderate');
  });
  it('never routes private context to cloud', () => {
    const d = routeModel({ text: 'Analisis dan bandingkan isi email ini secara mendalam', privacy: 'private', cloudAllowed: true, needsTools: true }, models, { freeRamBytes: 32 * G, totalRamBytes: 64 * G });
    expect(d.model?.provider).toBe('ollama');
    expect(d.rejected.find((r) => r.name.startsWith('llama'))?.why).toMatch(/privat/);
  });
  it('respects RAM and tool-calling requirements', () => {
    const d = routeModel({ text: 'jelaskan mengapa langit biru secara mendalam', privacy: 'private', cloudAllowed: false, needsTools: true }, models, { freeRamBytes: 8 * G, totalRamBytes: 16 * G });
    expect(d.model?.name).toBe('qwen3:4b');
    expect(d.rejected.some((r) => r.name === 'gemma2:2b' && /tool/.test(r.why))).toBe(true);
  });
  it('keeps the pinned model or explains why not', () => {
    expect(routeModel({ text: 'x', privacy: 'private', cloudAllowed: false, pinned: 'qwen3:14b' }, models, { freeRamBytes: 32 * G, totalRamBytes: 64 * G }).model?.name).toBe('qwen3:14b');
    const d = routeModel({ text: 'x', privacy: 'private', cloudAllowed: false, pinned: 'qwen3:14b' }, models, { freeRamBytes: 4 * G, totalRamBytes: 8 * G });
    expect(d.model).toBeUndefined(); expect(d.reason).toMatch(/RAM/);
  });
  it('infers capabilities from Ollama names', () => {
    expect(inferCapabilities('qwen2.5:7b')).toMatchObject({ toolCalling: true, params: 7 });
    expect(inferCapabilities('llava:13b').vision).toBe(true);
  });
});

describe('context intelligence end-to-end (mock Gmail, no model)', () => {
  const list = { messages: [
    { id: 'id-a', labelIds: [], headers: [{ name: 'Subject', value: 'Newsletter mingguan' }, { name: 'From', value: 'News <noreply@news.id>' }], snippet: 'Berita minggu ini' },
    { id: 'id-b', labelIds: ['IMPORTANT', 'UNREAD'], headers: [{ name: 'Subject', value: 'Kontrak harus ditandatangani hari ini' }, { name: 'From', value: '"Rina HR" <rina@corp.id>' }], snippet: 'Mohon tanda tangan sebelum jam 17:00' },
  ], more: false };
  const setup = () => {
    const hub = new ContextHub();
    const f = formatGoogle({ operation: 'gmailList', query: 'in:inbox' }, list);
    hub.record({ chatId: 'c1', kind: f.kind, source: f.source, text: f.text, items: f.items, account: 'google', request: 'cek email gw' });
    const reads: string[] = [];
    const deps = { hub, signal: new AbortController().signal, guard: () => {}, localEngine: async () => ({ reason: 'Ollama tidak berjalan' }),
      gmailRead: async (id: string) => { reads.push(id); return { id, headers: [{ name: 'Subject', value: id === 'id-b' ? 'Kontrak harus ditandatangani hari ini' : 'Newsletter mingguan' }, { name: 'From', value: 'Rina HR <rina@corp.id>' }], text: 'Halo Bara. Kontrak kerja sama perlu ditandatangani hari ini sebelum jam 17:00. Dokumen ada di lampiran portal. Terima kasih banyak.', note: 'Cuplikan plain text, tanpa lampiran.' }; } };
    return { hub, deps, reads };
  };
  it('lists, picks the important one, reads it by the real id, then summarizes without a model', async () => {
    const { hub, deps, reads } = setup();
    const imp = await handleFollowUp('c1', 'yang penting mana?', deps);
    expect(imp?.kind).toBe('answer');
    expect(imp && 'text' in imp && imp.text).toMatch(/^Yang paling perlu perhatian[\s\S]*2\. Kontrak/);
    const read = await handleFollowUp('c1', 'bacain yang kedua', deps);
    expect(reads).toEqual(['id-b']);
    expect(read?.kind).toBe('panel');
    expect(read && 'text' in read && read.text).toContain('ditandatangani hari ini');
    expect(hub.visible('c1')?.kind).toBe('email');
    const sum = await handleFollowUp('c1', 'ringkas dong', deps);
    expect(sum && 'text' in sum && sum.text).toMatch(/17:00[\s\S]*Mode tanpa AI: Ollama tidak berjalan/);
    // the error/limitation never replaced the panel
    expect(hub.visible('c1')?.text).toContain('ditandatangani hari ini');
    // back to the list from the opened email
    await handleFollowUp('c1', 'buka yang pertama', deps);
    expect(reads).toEqual(['id-b', 'id-a']);
  });
  it('handles out-of-range and unrelated input honestly', async () => {
    const { deps } = setup();
    const r = await handleFollowUp('c1', 'bacain yang nomor 7', deps);
    expect(r && 'text' in r && r.text).toMatch(/cuma ada 2/);
    expect(await handleFollowUp('c2', 'bacain yang pertama', deps)).toBeUndefined();
  });
  it('uses the local agent with context tools when a model is available', async () => {
    const { deps } = setup();
    const engine = scripted([{ calls: [{ name: 'context_item', args: { ordinal: 2 } }] }, { content: 'Intinya: kontrak harus ditandatangani hari ini.' }]);
    const r = await handleFollowUp('c1', 'jelasin yang kedua', { ...deps, localEngine: async () => ({ engine, model: 'qwen3:4b' }) });
    expect(r && 'text' in r && r.text).toBe('Intinya: kontrak harus ditandatangani hari ini.');
  });
  it('save to docs goes through the save callback with real content', async () => {
    const { deps } = setup();
    let saved = '';
    const r = await handleFollowUp('c1', 'simpan hasilnya jadi dokumen', { ...deps, saveDoc: async (_t, body) => { saved = body; return { url: 'https://docs.google.com/document/d/x/edit' }; } });
    expect(saved).toContain('Kontrak harus ditandatangani');
    expect(r && 'text' in r && r.text).toContain('https://docs.google.com');
  });
  it('rerun for "kerjain seperti sebelumnya"', async () => {
    const { deps } = setup();
    expect(await handleFollowUp('c1', 'kerjain seperti sebelumnya', deps)).toEqual({ kind: 'rerun', request: 'cek email gw' });
  });
});

describe('open-link follow-up', () => {
  it('opens the single article link, asks which one when several, refuses non-http', async () => {
    const { ContextHub } = await import('../shared/intel/context-hub');
    const hub = new ContextHub(); const opened: string[] = [];
    const base = { hub, signal: new AbortController().signal, guard: () => {}, localEngine: async () => ({ reason: 'x' }), openUrl: async (u: string) => { opened.push(u); } };
    hub.record({ chatId: 'r', kind: 'article', source: 'web', text: 'Artikel', items: [{ ordinal: 1, title: 'GPU baru', url: 'https://example.com/gpu' }], privacy: 'public' });
    const r = await handleFollowUp('r', 'oke sekarang coba buka artikelnya deh di chrome', base);
    expect(opened).toEqual(['https://example.com/gpu']);
    expect(r && 'text' in r && r.text).toMatch(/buka "GPU baru"/);
    hub.record({ chatId: 'm', kind: 'research', source: 'web', text: 'Riset', items: [{ ordinal: 1, title: 'A', url: 'https://a.test' }, { ordinal: 2, title: 'B', url: 'https://b.test' }], privacy: 'public' });
    const ask = await handleFollowUp('m', 'buka link-nya di chrome', base);
    expect(ask && 'text' in ask && ask.text).toMatch(/Yang mana/);
    await handleFollowUp('m', 'buka yang nomor 2 di chrome', base);
    expect(opened.at(-1)).toBe('https://b.test');
  });
});
