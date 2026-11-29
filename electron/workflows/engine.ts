// Small durable workflow engine with suspend/resume for ABUD.
//
// API shape adapted from Mastra workflows (Apache-2.0, Copyright (c) 2025 Kepler
// Software, Inc.): packages/core/src/workflows (createStep / createWorkflow /
// .then() / .commit(), run.start(), run.resume({ step, resumeData }), suspend()
// with suspendData, snapshots that survive restarts; docs/workflows/suspend-and-resume.mdx).
// Modified: sequential steps only, zod validation of input and resumeData, file
// snapshots (one JSON file per run, atomic rename), run tags + TTL so a
// conversation can find its pending run, bail() to cancel and hand the turn back.
// No branching, parallel, sleep or nested workflows. See third-party/mastra/NOTICE.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ZodType } from 'zod';

const SUSPEND = Symbol('abud.workflow.suspend');
const BAIL = Symbol('abud.workflow.bail');
type Suspended = { [SUSPEND]: true; payload: unknown };
type Bailed = { [BAIL]: true; reason: string };

export type StepContext<I, R, S> = {
  inputData: I;
  resumeData?: R;
  suspendData?: S;
  runId: string;
  tags: Record<string, string>;
  state: Record<string, unknown>;
  setState: (patch: Record<string, unknown>) => void;
  suspend: (payload: S) => Suspended;
  bail: (reason?: string) => Bailed;
  signal?: AbortSignal;
};
export type Step<I = any, O = any, R = any, S = any> = {
  id: string;
  inputSchema?: ZodType<I>;
  resumeSchema?: ZodType<R>;
  execute: (ctx: StepContext<I, R, S>) => Promise<O | Suspended | Bailed> | O | Suspended | Bailed;
};
export function createStep<I = any, O = any, R = any, S = any>(step: Step<I, O, R, S>): Step<I, O, R, S> {
  return step;
}

export type RunStatus = 'running' | 'suspended' | 'success' | 'failed' | 'cancelled';
export type Snapshot = {
  version: 1;
  runId: string;
  workflowId: string;
  status: RunStatus;
  stepIndex: number;
  stepInput: unknown;
  suspendPayload?: unknown;
  result?: unknown;
  error?: string;
  state: Record<string, unknown>;
  tags: Record<string, string>;
  steps: { id: string; status: RunStatus; at: string }[];
  created: string;
  updated: string;
  expires?: string;
};
export type RunResult<O = unknown, S = unknown> =
  | { status: 'success'; runId: string; result: O }
  | { status: 'suspended'; runId: string; stepId: string; payload: S }
  | { status: 'cancelled'; runId: string; reason: string }
  | { status: 'failed'; runId: string; error: string };

export interface RunStore {
  load(runId: string): Snapshot | undefined;
  save(s: Snapshot): void;
  remove(runId: string): void;
  list(): Snapshot[];
}

export class MemoryRunStore implements RunStore {
  private runs = new Map<string, Snapshot>();
  load(id: string) {
    const s = this.runs.get(id);
    return s && structuredClone(s);
  }
  save(s: Snapshot) {
    this.runs.set(s.runId, structuredClone(s));
  }
  remove(id: string) {
    this.runs.delete(id);
  }
  list() {
    return [...this.runs.values()].map(s => structuredClone(s));
  }
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
/** One JSON file per run. Survives app restarts; corrupt files are ignored, not fatal. */
export class FileRunStore implements RunStore {
  constructor(private dir: string) {}
  private path(id: string) {
    if (!SAFE_ID.test(id)) throw Error('runId tidak valid');
    return join(this.dir, id + '.json');
  }
  load(id: string) {
    try {
      const p = this.path(id);
      if (!existsSync(p)) return;
      const s = JSON.parse(readFileSync(p, 'utf8')) as Snapshot;
      return s?.version === 1 && s.runId === id ? s : undefined;
    } catch {
      return;
    }
  }
  save(s: Snapshot) {
    mkdirSync(this.dir, { recursive: true });
    const p = this.path(s.runId), tmp = p + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(tmp, JSON.stringify(s), { mode: 0o600, flag: 'wx' });
      renameSync(tmp, p);
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  remove(id: string) {
    rmSync(this.path(id), { force: true });
  }
  list() {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter(f => f.endsWith('.json'))
      .map(f => this.load(f.slice(0, -5)))
      .filter((s): s is Snapshot => !!s);
  }
}

export class Workflow<I = any, O = any> {
  private steps: Step[] = [];
  private committed = false;
  constructor(
    readonly id: string,
    private inputSchema?: ZodType<I>,
  ) {}
  then(step: Step): this {
    if (this.committed) throw Error(`Workflow ${this.id} sudah di-commit`);
    if (this.steps.some(s => s.id === step.id)) throw Error(`Step ${step.id} duplikat`);
    this.steps.push(step);
    return this;
  }
  commit(): this {
    if (!this.steps.length) throw Error(`Workflow ${this.id} tidak punya step`);
    this.committed = true;
    return this;
  }
  stepIds() {
    return this.steps.map(s => s.id);
  }
  createRun(opts: { store: RunStore; runId?: string; tags?: Record<string, string>; ttlMs?: number; now?: () => Date }) {
    if (!this.committed) throw Error(`Workflow ${this.id} belum di-commit`);
    return new Run<I, O>(this, this.steps, this.inputSchema, opts);
  }
}
export function createWorkflow<I = any, O = any>(opts: { id: string; inputSchema?: ZodType<I> }) {
  return new Workflow<I, O>(opts.id, opts.inputSchema);
}

export class Run<I, O> {
  readonly runId: string;
  private now: () => Date;
  constructor(
    private workflow: Workflow<I, O>,
    private steps: Step[],
    private inputSchema: ZodType<I> | undefined,
    private opts: { store: RunStore; runId?: string; tags?: Record<string, string>; ttlMs?: number; now?: () => Date },
  ) {
    this.runId = opts.runId ?? randomUUID();
    this.now = opts.now ?? (() => new Date());
  }
  snapshot() {
    return this.opts.store.load(this.runId);
  }
  async start(args: { inputData: I; signal?: AbortSignal }): Promise<RunResult<O>> {
    if (this.opts.store.load(this.runId)) throw Error(`Run ${this.runId} sudah ada`);
    const at = this.now().toISOString();
    const snap: Snapshot = {
      version: 1,
      runId: this.runId,
      workflowId: this.workflow.id,
      status: 'running',
      stepIndex: 0,
      stepInput: undefined,
      state: {},
      tags: { ...(this.opts.tags ?? {}) },
      steps: [],
      created: at,
      updated: at,
      expires: this.opts.ttlMs ? new Date(this.now().getTime() + this.opts.ttlMs).toISOString() : undefined,
    };
    try {
      snap.stepInput = this.inputSchema ? this.inputSchema.parse(args.inputData) : args.inputData;
    } catch (e) {
      return { status: 'failed', runId: this.runId, error: 'Input workflow tidak valid: ' + (e as Error).message };
    }
    return this.drive(snap, undefined, args.signal);
  }
  /** Resume the suspended step (optionally checked by id) with data validated against its resumeSchema. */
  async resume(args: { resumeData: unknown; step?: string; signal?: AbortSignal }): Promise<RunResult<O>> {
    const snap = this.opts.store.load(this.runId);
    if (!snap) return { status: 'failed', runId: this.runId, error: 'Run tidak ditemukan' };
    if (snap.workflowId !== this.workflow.id) return { status: 'failed', runId: this.runId, error: 'Run milik workflow lain' };
    if (snap.status !== 'suspended') return { status: 'failed', runId: this.runId, error: `Run tidak sedang tertunda (${snap.status})` };
    if (snap.expires && Date.parse(snap.expires) < this.now().getTime()) {
      this.finish(snap, 'cancelled');
      return { status: 'cancelled', runId: this.runId, reason: 'kedaluwarsa' };
    }
    const step = this.steps[snap.stepIndex];
    if (!step) return { status: 'failed', runId: this.runId, error: 'Step tidak ada di versi workflow ini' };
    if (args.step && args.step !== step.id) return { status: 'failed', runId: this.runId, error: `Yang tertunda adalah step ${step.id}` };
    let resumeData = args.resumeData;
    try {
      if (step.resumeSchema) resumeData = step.resumeSchema.parse(resumeData);
    } catch (e) {
      return { status: 'failed', runId: this.runId, error: 'Data resume tidak valid: ' + (e as Error).message };
    }
    snap.status = 'running';
    return this.drive(snap, { resumeData, suspendData: snap.suspendPayload }, args.signal);
  }
  cancel(reason = 'dibatalkan') {
    const snap = this.opts.store.load(this.runId);
    if (snap && (snap.status === 'suspended' || snap.status === 'running')) this.finish(snap, 'cancelled', { error: reason });
  }
  private finish(snap: Snapshot, status: RunStatus, extra: Partial<Snapshot> = {}) {
    Object.assign(snap, extra, { status, updated: this.now().toISOString() });
    // Finished runs are not needed for resume; keep the store small.
    if (status === 'suspended') this.opts.store.save(snap);
    else this.opts.store.remove(snap.runId);
  }
  private async drive(snap: Snapshot, resume: { resumeData: unknown; suspendData: unknown } | undefined, signal?: AbortSignal): Promise<RunResult<O>> {
    let input = snap.stepInput;
    for (let i = snap.stepIndex; i < this.steps.length; i++) {
      const step = this.steps[i];
      snap.stepIndex = i;
      snap.stepInput = input;
      try {
        signal?.throwIfAborted();
        if (step.inputSchema && !resume) input = step.inputSchema.parse(input);
        const out = await step.execute({
          inputData: input,
          resumeData: resume?.resumeData,
          suspendData: resume?.suspendData as never,
          runId: snap.runId,
          tags: snap.tags,
          state: snap.state,
          setState: patch => {
            snap.state = { ...snap.state, ...patch };
          },
          suspend: payload => ({ [SUSPEND]: true, payload }) as Suspended,
          bail: (reason = 'dibatalkan') => ({ [BAIL]: true, reason }) as Bailed,
          signal,
        });
        resume = undefined;
        if (out && typeof out === 'object' && SUSPEND in out) {
          snap.suspendPayload = (out as Suspended).payload;
          snap.steps.push({ id: step.id, status: 'suspended', at: this.now().toISOString() });
          this.finish(snap, 'suspended');
          return { status: 'suspended', runId: snap.runId, stepId: step.id, payload: snap.suspendPayload };
        }
        if (out && typeof out === 'object' && BAIL in out) {
          this.finish(snap, 'cancelled');
          return { status: 'cancelled', runId: snap.runId, reason: (out as Bailed).reason };
        }
        snap.steps.push({ id: step.id, status: 'success', at: this.now().toISOString() });
        snap.suspendPayload = undefined;
        input = out;
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        this.finish(snap, 'failed', { error });
        if (signal?.aborted) throw e;
        return { status: 'failed', runId: snap.runId, error };
      }
    }
    this.finish(snap, 'success', { result: input });
    return { status: 'success', runId: snap.runId, result: input as O };
  }
}

/** Finds suspended runs by tag, e.g. the one waiting for an answer in a chat. Expired runs are dropped. */
export function findSuspended(store: RunStore, tags: Record<string, string>, now = new Date()): Snapshot | undefined {
  let best: Snapshot | undefined;
  for (const s of store.list()) {
    if (s.status !== 'suspended') continue;
    if (s.expires && Date.parse(s.expires) < now.getTime()) {
      store.remove(s.runId);
      continue;
    }
    if (Object.entries(tags).every(([k, v]) => s.tags[k] === v) && (!best || s.updated > best.updated)) best = s;
  }
  return best;
}
