import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { createStep, createWorkflow, FileRunStore, MemoryRunStore, findSuspended } from '../electron/workflows/engine';
import { ConversationFlows, askStep, forgetAllFinish, forgetAllWorkflow, yesNo } from '../electron/workflows/conversation';

let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'abud-wf-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const approval = createStep<{ email: string }, { output: string }, { approved: boolean }, { ask: string }>({
  id: 'approve',
  resumeSchema: z.object({ approved: z.boolean() }),
  execute: ({ inputData, resumeData, suspend }) => (resumeData?.approved ? { output: 'terkirim ke ' + inputData.email } : suspend({ ask: 'Kirim?' })),
});
const wf = () =>
  createWorkflow<{ email: string }, { output: string }>({ id: 'send', inputSchema: z.object({ email: z.string().email() }) })
    .then(approval)
    .then(createStep({ id: 'done', execute: ({ inputData }) => ({ output: inputData.output + '!' }) }))
    .commit();

describe('workflow engine', () => {
  it('suspends, then resumes after a restart from the file snapshot', async () => {
    const run = wf().createRun({ store: new FileRunStore(dir), runId: 'r1', tags: { chatId: 'c1' } });
    const first = await run.start({ inputData: { email: 'a@b.co' } });
    expect(first).toMatchObject({ status: 'suspended', stepId: 'approve', payload: { ask: 'Kirim?' } });

    // New process: new store object, new workflow object, same folder.
    const store = new FileRunStore(dir);
    expect(findSuspended(store, { chatId: 'c1' })?.runId).toBe('r1');
    const again = wf().createRun({ store, runId: 'r1' });
    expect(await again.resume({ step: 'approve', resumeData: { approved: true } })).toEqual({ status: 'success', runId: 'r1', result: { output: 'terkirim ke a@b.co!' } });
    expect(store.list()).toEqual([]);
  });

  it('validates input and resume data', async () => {
    const store = new MemoryRunStore();
    expect((await wf().createRun({ store }).start({ inputData: { email: 'bukan email' } })).status).toBe('failed');
    const run = wf().createRun({ store, runId: 'r2' });
    await run.start({ inputData: { email: 'a@b.co' } });
    const bad = await run.resume({ resumeData: { approved: 'yes' } });
    expect(bad.status).toBe('failed');
    expect(store.load('r2')?.status).toBe('suspended'); // still resumable
    expect((await run.resume({ step: 'done', resumeData: {} })).status).toBe('failed');
  });

  it('expires stale runs', async () => {
    let now = new Date('2026-11-29T00:00:00Z');
    const store = new MemoryRunStore();
    const run = wf().createRun({ store, runId: 'r3', ttlMs: 60000, now: () => now });
    await run.start({ inputData: { email: 'a@b.co' } });
    now = new Date('2026-11-29T00:05:00Z');
    expect((await run.resume({ resumeData: { approved: true } })).status).toBe('cancelled');
  });

  it('records a thrown step as failed', async () => {
    const boom = createWorkflow({ id: 'boom' }).then(createStep({ id: 'x', execute: () => { throw Error('rusak'); } })).commit();
    expect(await boom.createRun({ store: new MemoryRunStore() }).start({ inputData: {} })).toMatchObject({ status: 'failed', error: 'rusak' });
  });
});

describe('conversation flows', () => {
  it('reads yes and no in Indonesian', () => {
    expect(yesNo('iya hapus aja')).toBe('yes');
    expect(yesNo('Bud, gak jadi')).toBe('no');
    expect(yesNo('cuaca besok gimana?')).toBeUndefined();
  });

  it('forget-all asks first, survives restart, and clears on yes', async () => {
    let items = 3;
    const ports = { describe: () => items, clear: () => { const n = items; items = 0; return n; } };
    const make = () => new ConversationFlows(new FileRunStore(dir)).register(forgetAllWorkflow(ports), forgetAllFinish);
    expect(await make().start('chat', 'memory.forget-all', {})).toContain('Ada 3 hal');
    expect(items).toBe(3);
    // restart
    const flows = make();
    expect((await flows.reply('other-chat', 'ya')).handled).toBe(false);
    expect(await flows.reply('chat', 'iya')).toEqual({ handled: true, reply: expect.stringContaining('3 item') });
    expect(items).toBe(0);
    expect(flows.pending('chat')).toBeUndefined();
  });

  it('no cancels; an unrelated message goes back to normal chat', async () => {
    const ports = { describe: () => 1, clear: () => 1 };
    const flows = new ConversationFlows(new MemoryRunStore()).register(forgetAllWorkflow(ports), forgetAllFinish);
    await flows.start('c', 'memory.forget-all', {});
    expect(await flows.reply('c', 'tidak')).toEqual({ handled: true, reply: expect.stringContaining('batal') });
    await flows.start('c', 'memory.forget-all', {});
    expect(await flows.reply('c', 'eh cuaca besok gimana')).toEqual({ handled: false });
    expect(flows.pending('c')).toBeUndefined();
  });

  it('askStep understands a follow-up answer such as "2 jam"', async () => {
    const duration = createWorkflow<{ title: string; minutes?: number }>({ id: 'agenda' })
      .then(
        askStep<{ title: string; minutes?: number }, number>('duration', {
          ask: i => `Berapa lama ${i.title}?`,
          parse: t => { const m = /(\d+)\s*(jam|menit)/i.exec(t); return m ? Number(m[1]) * (m[2].toLowerCase() === 'jam' ? 60 : 1) : undefined; },
          merge: (i, minutes) => ({ ...i, minutes }),
        }),
      )
      .commit();
    const flows = new ConversationFlows(new MemoryRunStore()).register(duration, r => (r.status === 'success' ? `Dicatat ${(r.result as { minutes: number }).minutes} menit.` : undefined));
    expect(await flows.start('c', 'agenda', { title: 'rapat' })).toBe('Berapa lama rapat?');
    expect(await flows.reply('c', '2 jam')).toEqual({ handled: true, reply: 'Dicatat 120 menit.' });
  });
});
