// Conversation-bound workflows: a run that suspends with a question waits for the
// user's next message in the same chat, even across an app restart.
import { z } from 'zod';
import { createStep, createWorkflow, findSuspended, type RunResult, type RunStore, type Workflow } from './engine';

export type Question = { question: string };
export type Reply = { text: string };
export const replySchema = z.object({ text: z.string().trim().min(1).max(2000) });

const YES = /^(?:ya|iya|iyaa|yes|y|yup|ok|oke|okay|boleh|lanjut|setuju|betul|benar|sip|gas|hapus(?: aja| saja)?|yakin)(?:[ ,.!]+(?:ya|dong|deh|aja|saja|hapus|semua|semuanya|yakin|lanjut))*[.!]*$/i;
const NO = /^(?:tidak|nggak|gak|ga|enggak|engga|no|n|jangan|batal|batalkan|cancel|gak jadi|nggak jadi|ga jadi|tidak jadi|stop)(?:[ ,.!]+(?:ya|dong|deh|aja|saja|jadi|dulu))*[.!]*$/i;
export function yesNo(text: string): 'yes' | 'no' | undefined {
  const t = text.trim().replace(/^(?:abud|bud)[,\s]+/i, '');
  if (YES.test(t)) return 'yes';
  if (NO.test(t)) return 'no';
}

/** A confirmation gate: suspends with `question`, continues on yes, cancels on no, hands back anything else. */
export function confirmStep<I>(id: string, question: (input: I) => string) {
  return createStep<I, I, Reply, Question>({
    id,
    resumeSchema: replySchema,
    execute: ({ inputData, resumeData, suspend, bail }) => {
      if (!resumeData) return suspend({ question: question(inputData) });
      const answer = yesNo(resumeData.text);
      if (answer === 'yes') return inputData;
      return bail(answer === 'no' ? 'ditolak' : 'lain');
    },
  });
}

/**
 * Asks until `parse` can read a value from the reply (e.g. "2 jam" → 120 minutes).
 * A clear "no"/"batal" cancels; an unrelated message hands the turn back to normal chat.
 */
export function askStep<I, V>(id: string, opts: { ask: (input: I) => string; parse: (text: string, input: I) => V | undefined; merge: (input: I, value: V) => I; retry?: string }) {
  return createStep<I, I, Reply, Question & { tries?: number }>({
    id,
    resumeSchema: replySchema,
    execute: ({ inputData, resumeData, suspendData, suspend, bail }) => {
      if (!resumeData) return suspend({ question: opts.ask(inputData), tries: 0 });
      if (yesNo(resumeData.text) === 'no') return bail('ditolak');
      const value = opts.parse(resumeData.text, inputData);
      if (value !== undefined) return opts.merge(inputData, value);
      const tries = (suspendData?.tries ?? 0) + 1;
      if (tries >= 2) return bail('lain');
      return suspend({ question: opts.retry ?? opts.ask(inputData), tries });
    },
  });
}

export type FlowOutcome = { handled: false } | { handled: true; reply: string };
type Finisher = (result: RunResult) => string | undefined;

export class ConversationFlows {
  private workflows = new Map<string, { workflow: Workflow; finish: Finisher }>();
  constructor(
    private store: RunStore,
    private ttlMs = 15 * 60000,
    private now = () => new Date(),
  ) {}
  register(workflow: Workflow, finish: Finisher) {
    this.workflows.set(workflow.id, { workflow, finish });
    return this;
  }
  pending(chatId: string) {
    return findSuspended(this.store, { chatId }, this.now());
  }
  /** Start a workflow for this chat. Any older pending run in the chat is cancelled first. */
  async start(chatId: string, workflowId: string, inputData: unknown): Promise<string> {
    const entry = this.workflows.get(workflowId);
    if (!entry) throw Error('Workflow tidak dikenal: ' + workflowId);
    this.cancel(chatId);
    const run = entry.workflow.createRun({ store: this.store, tags: { chatId }, ttlMs: this.ttlMs, now: this.now });
    return this.render(entry, await run.start({ inputData })) ?? '';
  }
  /** Route a user message to the chat's pending run, if there is one. */
  async reply(chatId: string, text: string, signal?: AbortSignal): Promise<FlowOutcome> {
    const snap = this.pending(chatId);
    if (!snap) return { handled: false };
    const entry = this.workflows.get(snap.workflowId);
    if (!entry) {
      this.store.remove(snap.runId);
      return { handled: false };
    }
    const run = entry.workflow.createRun({ store: this.store, runId: snap.runId, now: this.now });
    const result = await run.resume({ resumeData: { text }, signal });
    // Not an answer to the question: let ordinary chat handle it.
    if (result.status === 'cancelled' && result.reason === 'lain') return { handled: false };
    if (result.status === 'failed' && /resume tidak valid/i.test(result.error)) return { handled: false };
    const reply = this.render(entry, result);
    return reply === undefined ? { handled: false } : { handled: true, reply };
  }
  cancel(chatId: string) {
    for (;;) {
      const snap = this.pending(chatId);
      if (!snap) return;
      this.store.remove(snap.runId);
    }
  }
  private render(entry: { finish: Finisher }, result: RunResult) {
    if (result.status === 'suspended') return (result.payload as Question).question;
    return entry.finish(result);
  }
}

export type ForgetAllPorts = { clear: () => number; describe: () => number };
/** "lupakan semua tentang aku": ask once, then clear every memory store. */
export function forgetAllWorkflow(ports: ForgetAllPorts) {
  return createWorkflow<{ reason?: string }, { cleared: number }>({ id: 'memory.forget-all' })
    .then(
      confirmStep<{ reason?: string }>('confirm', () => {
        const n = ports.describe();
        return n
          ? `Yakin semua memori tentang lo dihapus? Ada ${n} hal yang gue ingat dan ini tidak bisa dibatalkan. Jawab "ya" untuk menghapus atau "tidak" untuk batal.`
          : 'Memori gue tentang lo sudah kosong. Tetap kosongkan? Jawab "ya" atau "tidak".';
      }),
    )
    .then(createStep({ id: 'clear', execute: () => ({ cleared: ports.clear() }) }))
    .commit();
}
export const forgetAllFinish: Finisher = result => {
  if (result.status === 'success') return `Beres. Semua memori tentang lo sudah gue hapus (${(result.result as { cleared: number }).cleared} item).`;
  if (result.status === 'cancelled') return 'Oke, batal. Memori tetap tersimpan.';
  if (result.status === 'failed') return 'Memori belum bisa dihapus: ' + result.error;
};
