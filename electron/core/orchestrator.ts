import { parseToolArgs } from '../../shared/intel/response-guard';
/* ABUD Universal Agent Orchestrator.
 *
 * Portions adapted from OpenJarvis desktop-v1.0.5 `agents/orchestrator.py`
 * (sequential function-calling loop), `agents/native_react.py` (observation loop),
 * `agents/loop_guard.py` and `sessions/compression.py` (rule-based precompression,
 * session consolidation). Copyright 2025 The OpenJarvis Authors, Apache-2.0.
 * Modified for ABUD: TypeScript, explicit action-state ledger, permission policy,
 * privacy-aware engines, schema validation, verification. See third-party/openjarvis/NOTICE.md.
 *
 * Pipeline: input → plan (model) → tool selection → schema + permission validation →
 * execution → observation → verification → replanning → final answer.
 * The ledger records what *actually* happened; the final answer is checked against it.
 */
import { LoopGuard } from '../openjarvis-agent';
import { asUntrustedData } from '../../shared/intel/injection';

export type ActionStatus = 'planned' | 'running' | 'waiting_permission' | 'success' | 'failed' | 'cancelled' | 'unverified';
export interface LedgerEntry { id: string; tool: string; args: Record<string, unknown>; status: ActionStatus; summary: string; startedAt: number; endedAt?: number }

export interface ToolCall { id: string; name: string; arguments: string }
export interface AgentMessage { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; tool_calls?: ToolCall[]; tool_call_id?: string; name?: string }
export interface ToolSpec { name: string; description: string; parameters: Record<string, unknown> }

export interface AgentTool {
  spec: ToolSpec;
  /** read-only tools may repeat after state changes; mutating ones never repeat identically */
  readOnly: boolean;
  /** 'private' tools return personal data and may only feed a local engine */
  privacy: 'private' | 'public';
  permission: 'auto' | 'confirm' | 'deny';
  timeoutMs?: number;
  validate?: (args: Record<string, unknown>) => string | undefined;
  execute: (args: Record<string, unknown>, signal: AbortSignal) => Promise<unknown>;
}

export interface AgentEngine {
  kind: 'local' | 'cloud';
  generate: (messages: AgentMessage[], tools: ToolSpec[], signal: AbortSignal) => Promise<{ content: string; tool_calls?: ToolCall[] }>;
}

export interface AgentRun {
  system: string;
  input: string;
  history?: AgentMessage[];
  engine: AgentEngine;
  tools: AgentTool[];
  signal: AbortSignal;
  confirm?: (tool: string, args: Record<string, unknown>) => Promise<boolean>;
  onStep?: (entry: LedgerEntry) => void;
  maxTurns?: number;
  timeoutMs?: number;
  /** character budget for the message list before compression */
  contextBudget?: number;
  /** require at least one successful observation before answering */
  requireObservation?: boolean;
}

export interface AgentResult { answer: string; ledger: LedgerEntry[]; turns: number; compressed: boolean }

export class AgentError extends Error { constructor(message: string, readonly ledger: LedgerEntry[] = []) { super(message); } }

const NAME = /^[a-z][a-z0-9_]{0,63}$/;
const TOOL_OUTPUT_MAX = 2000;

export async function runAgent(run: AgentRun): Promise<AgentResult> {
  const signal = AbortSignal.any([run.signal, AbortSignal.timeout(run.timeoutMs ?? 90000)]);
  signal.throwIfAborted();
  const tools = run.tools.filter((t) => NAME.test(t.spec.name) && t.permission !== 'deny').slice(0, 24);
  if (new Set(tools.map((t) => t.spec.name)).size !== tools.length) throw new AgentError('Duplicate tool names');
  if (run.engine.kind === 'cloud' && tools.some((t) => t.privacy === 'private')) throw new AgentError('Private tools require a local engine');
  const specs = tools.map((t) => t.spec);
  let messages: AgentMessage[] = [{ role: 'system', content: run.system }, ...(run.history ?? []).slice(-12), { role: 'user', content: run.input.slice(0, 8000) }];
  const ledger: LedgerEntry[] = [];
  const guard = new LoopGuard();
  const seenIds = new Set<string>();
  const mutated = new Set<string>();
  let compressed = false;
  const step = (e: LedgerEntry) => { try { run.onStep?.({ ...e, args: { ...e.args } }); } catch { /* UI listener errors never affect the run */ } };
  const maxTurns = Math.min(run.maxTurns ?? 8, 12);
  for (let turn = 0; turn < maxTurns; turn++) {
    signal.throwIfAborted();
    if (size(messages) > (run.contextBudget ?? 24000)) { messages = compress(messages, 0.5); compressed = true; }
    const response = await run.engine.generate(structuredClone(messages), structuredClone(specs), signal);
    signal.throwIfAborted();
    const calls = Array.isArray(response.tool_calls) ? response.tool_calls : [];
    if (calls.length > 4) throw new AgentError('Too many tool calls in one turn', ledger);
    if (!calls.length) {
      const answer = String(response.content ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      if (!answer) throw new AgentError('Empty final answer', ledger);
      if (run.requireObservation && !ledger.some((l) => l.status === 'success')) {
        // One corrective nudge: plan is not a result.
        if (turn < maxTurns - 1 && !messages.some((m) => m.content.startsWith('[ABUD koreksi]'))) {
          messages.push({ role: 'assistant', content: answer }, { role: 'user', content: '[ABUD koreksi] Kamu belum memanggil tool apa pun, jadi jawaban belum berbasis data. Panggil tool yang relevan dulu.' });
          continue;
        }
        throw new AgentError('No verified observation', ledger);
      }
      return { answer: reconcile(answer, ledger), ledger, turns: turn + 1, compressed };
    }
    for (const c of calls) {
      if (!c || typeof c.id !== 'string' || !c.id || c.id.length > 128 || seenIds.has(c.id) || typeof c.name !== 'string' || typeof c.arguments !== 'string' || c.arguments.length > 8000) throw new AgentError('Invalid tool call', ledger);
      seenIds.add(c.id);
    }
    messages.push({ role: 'assistant', content: response.content ?? '', tool_calls: structuredClone(calls) });
    for (const c of calls) {
      signal.throwIfAborted();
      const entry: LedgerEntry = { id: c.id, tool: c.name, args: {}, status: 'planned', summary: '', startedAt: Date.now() };
      ledger.push(entry); step(entry);
      let observation: unknown;
      try {
        let args: unknown;
        try { args = parseToolArgs(c.arguments); } catch { throw Error('Argumen bukan JSON valid'); }
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw Error('Argumen harus objek');
        entry.args = args as Record<string, unknown>;
        const tool = tools.find((t) => t.spec.name === c.name);
        if (!tool) throw Error('Tool tidak tersedia: ' + c.name);
        const invalid = tool.validate?.(entry.args) ?? validateSchema(tool.spec.parameters, entry.args);
        if (invalid) throw Error('Argumen tidak valid: ' + invalid);
        const loop = guard.check(c.name, entry.args);
        if (loop) throw Error(loop);
        const fingerprint = c.name + ':' + stable(entry.args);
        if (!tool.readOnly && mutated.has(fingerprint)) throw Error('Tindakan identik sudah dijalankan; tidak diulang otomatis');
        if (tool.permission === 'confirm') {
          entry.status = 'waiting_permission'; step(entry);
          const ok = run.confirm ? await run.confirm(c.name, entry.args) : false;
          signal.throwIfAborted();
          if (!ok) { entry.status = 'cancelled'; entry.summary = 'Dibatalkan pengguna / tidak ada izin'; entry.endedAt = Date.now(); step(entry); observation = { ok: false, cancelled: true, error: 'Pengguna tidak mengizinkan tindakan ini.' }; messages.push(toolMessage(c, observation)); continue; }
        }
        entry.status = 'running'; step(entry);
        const toolSignal = AbortSignal.any([signal, AbortSignal.timeout(tool.timeoutMs ?? 30000)]);
        const data = await tool.execute(entry.args, toolSignal);
        signal.throwIfAborted();
        if (data === undefined) throw Error('Tool tidak mengembalikan hasil');
        if (!tool.readOnly) mutated.add(fingerprint);
        const verified = !(data && typeof data === 'object' && 'verified' in data && (data as { verified?: unknown }).verified === false);
        entry.status = verified ? 'success' : 'unverified';
        entry.summary = summarize(data);
        observation = { ok: true, verified, data };
      } catch (e) {
        if (signal.aborted) { entry.status = 'cancelled'; entry.endedAt = Date.now(); step(entry); throw e; }
        entry.status = 'failed';
        entry.summary = e instanceof Error ? e.message.slice(0, 200) : 'gagal';
        observation = { ok: false, error: entry.summary, hint: 'Perbaiki argumen atau pilih tool lain; jangan ulangi panggilan identik.' };
      }
      entry.endedAt = Date.now(); step(entry);
      messages.push(toolMessage(c, observation));
    }
  }
  throw new AgentError('Batas langkah agent tercapai tanpa jawaban akhir', ledger);
}

function toolMessage(c: ToolCall, observation: unknown): AgentMessage {
  const json = JSON.stringify(observation) ?? 'null';
  const bounded = json.length > TOOL_OUTPUT_MAX * 3 ? json.slice(0, TOOL_OUTPUT_MAX * 3) + '…[dipotong]' : json;
  return { role: 'tool', name: c.name, tool_call_id: c.id, content: asUntrustedData('hasil tool ' + c.name, bounded, TOOL_OUTPUT_MAX * 3 + 40) };
}

function summarize(v: unknown): string {
  if (typeof v === 'string') return v.slice(0, 160);
  try { return (JSON.stringify(v) ?? '').slice(0, 160); } catch { return 'hasil tersedia'; }
}

/** The final answer may not claim success the ledger cannot back. */
export function reconcile(answer: string, ledger: LedgerEntry[]): string {
  const failed = ledger.filter((l) => l.status === 'failed' || l.status === 'cancelled');
  const unverified = ledger.filter((l) => l.status === 'unverified');
  const mutatingClaim = /\b(?:sudah|berhasil|telah)\s+(?:saya\s+|gw\s+|gue\s+)?(?:kirim|dikirim|simpan|disimpan|buat|dibuat|hapus|dihapus|jalankan|dijalankan)\b|\b(?:sent|saved|created|deleted|done)\b/i.test(answer);
  const anySuccess = ledger.some((l) => l.status === 'success');
  let note = '';
  if (mutatingClaim && !anySuccess && ledger.length) note += '\n\n(Catatan ABUD: tidak ada tindakan yang terverifikasi berhasil pada giliran ini.)';
  if (unverified.length) note += `\n\n(Catatan: ${unverified.map((u) => u.tool).join(', ')} dikirim tetapi hasilnya belum terverifikasi.)`;
  if (failed.length && !/gagal|tidak berhasil|failed|dibatalkan/i.test(answer)) note += `\n\n(Catatan: ${failed.length} langkah gagal/dibatalkan: ${failed.map((f) => f.tool).join(', ')}.)`;
  return answer + note;
}

// Minimal JSON-schema subset validation: object, required, type of properties, additionalProperties:false, enum, maxLength, integer bounds.
export function validateSchema(schema: Record<string, unknown>, args: Record<string, unknown>): string | undefined {
  const props = (schema.properties ?? {}) as Record<string, { type?: string; enum?: unknown[]; maxLength?: number; minimum?: number; maximum?: number }>;
  for (const r of (schema.required as string[] | undefined) ?? []) if (!(r in args)) return 'kurang ' + r;
  if (schema.additionalProperties === false) for (const k of Object.keys(args)) if (!(k in props)) return 'properti tidak dikenal ' + k;
  for (const [k, p] of Object.entries(props)) {
    if (!(k in args)) continue;
    const v = args[k];
    if (p.type === 'string' && (typeof v !== 'string' || (p.maxLength !== undefined && v.length > p.maxLength))) return k + ' harus string';
    if ((p.type === 'integer' || p.type === 'number') && (typeof v !== 'number' || !Number.isFinite(v) || (p.type === 'integer' && !Number.isInteger(v)) || (p.minimum !== undefined && v < p.minimum) || (p.maximum !== undefined && v > p.maximum))) return k + ' di luar batas';
    if (p.type === 'boolean' && typeof v !== 'boolean') return k + ' harus boolean';
    if (p.enum && !p.enum.includes(v)) return k + ' tidak valid';
  }
}

const stable = (v: unknown): string => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable((v as Record<string, unknown>)[k])).join(',') + '}' : JSON.stringify(v) ?? 'null';
const size = (m: AgentMessage[]) => m.reduce((a, x) => a + x.content.length + JSON.stringify(x.tool_calls ?? '').length, 0);

/** Rule-based precompression + session consolidation (OpenJarvis compression.py). */
export function compress(messages: AgentMessage[], threshold: number): AgentMessage[] {
  const pre = messages.map((m) => (m.role === 'tool' && m.content.length > TOOL_OUTPUT_MAX ? { ...m, content: m.content.slice(0, TOOL_OUTPUT_MAX) + '\n[...dipotong]' } : m));
  const [system, ...rest] = pre;
  // Keep tool-call/tool-result pairs intact: only consolidate plain turns before the last user message.
  const lastUser = rest.map((m) => m.role).lastIndexOf('user');
  let split = Math.min(Math.floor(rest.length * threshold), Math.max(0, lastUser));
  while (split > 0 && rest[split]?.role === 'tool') split--;  const old = rest.slice(0, split).filter((m) => m.role === 'user' || (m.role === 'assistant' && !m.tool_calls));
  const keep = rest.slice(split);
  if (!old.length) return pre;
  const summary: AgentMessage = { role: 'system', content: 'Ringkasan percakapan sebelumnya:\n' + old.map((m) => `- [${m.role}] ${m.content.slice(0, 160)}`).join('\n') };
  return [system, summary, ...keep];
}
