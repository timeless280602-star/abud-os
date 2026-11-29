// Client for the optional ABUD Server (server/ — FastAPI + pgvector + Redis + vLLM/transformers).
// Every call has a short timeout and every failure is reported to the caller, which falls back
// to what the desktop already does on its own (BM25 recall, 9Router/Groq, local memory).
import type { Embedder } from './memory/recall';

export type ServerStatus = {
  version: string;
  cache: { name: string; ok: boolean };
  vectors: { name: string; ok: boolean; dim: number };
  embedder: { name: string; dim: number };
  backends: { name: string; model: string; ok: boolean }[];
};
export type MemoryHit = { id: string; text: string; metadata: Record<string, unknown>; score: number };

export class AbudServerError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export class AbudServerClient {
  constructor(readonly base: string, private token: string, private transport: typeof fetch = fetch, private timeoutMs = 8000) {}

  private async call<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
    const signals = [AbortSignal.timeout(init.timeoutMs ?? this.timeoutMs)];
    if (init.signal) signals.push(init.signal);
    let r: Response;
    try {
      r = await this.transport(this.base + path, {
        method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
        headers: { ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}), ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.any(signals),
        redirect: 'error',
      });
    } catch (e) {
      init.signal?.throwIfAborted();
      throw new AbudServerError(`ABUD Server tidak bisa dihubungi (${e instanceof Error && e.name === 'TimeoutError' ? 'waktu tunggu habis' : 'koneksi gagal'})`);
    }
    if (r.status === 401) throw new AbudServerError('Token ABUD Server salah atau belum diisi', 401);
    if (!r.ok) throw new AbudServerError(`ABUD Server menjawab HTTP ${r.status}`, r.status);
    return (await r.json()) as T;
  }

  async health(signal?: AbortSignal): Promise<boolean> {
    try {
      const h = await this.call<{ status?: string; service?: string }>('/health', { signal, timeoutMs: 3000 });
      return h.status === 'ok' && h.service === 'abud-server';
    } catch (e) {
      signal?.throwIfAborted();
      return false;
    }
  }

  status(signal?: AbortSignal) { return this.call<ServerStatus>('/v1/status', { signal }); }

  async embed(texts: string[], inputType: 'query' | 'passage', signal?: AbortSignal): Promise<number[][]> {
    if (!texts.length) return [];
    const out = await this.call<{ data: { index: number; embedding: number[] }[] }>('/v1/embeddings', { body: { input: texts, input_type: inputType }, signal });
    const data = [...(out.data ?? [])].sort((a, b) => a.index - b.index).map(d => d.embedding);
    if (data.length !== texts.length || data.some(v => !Array.isArray(v) || !v.length)) throw new AbudServerError('Jawaban embedding ABUD Server tidak lengkap');
    return data;
  }

  /** The recall hook's shape: first text is the query, the rest are candidates. */
  embedder(): Embedder {
    return async (texts, signal) => {
      const [query, ...docs] = texts;
      const [q, d] = await Promise.all([this.embed([query], 'query', signal), this.embed(docs, 'passage', signal)]);
      return [...q, ...d];
    };
  }

  upsert(namespace: string, items: { id: string; text: string; metadata?: Record<string, unknown> }[], signal?: AbortSignal) {
    return this.call<{ upserted: number; store: string }>('/v1/memory/upsert', { body: { namespace, items }, signal, timeoutMs: 20000 });
  }

  async search(namespace: string, query: string, k = 5, signal?: AbortSignal): Promise<MemoryHit[]> {
    return (await this.call<{ hits?: MemoryHit[] }>('/v1/memory/search', { body: { namespace, query, k }, signal })).hits ?? [];
  }

  remove(namespace: string, ids: string[] | 'all', signal?: AbortSignal) {
    return this.call<{ deleted: number }>('/v1/memory/delete', { body: ids === 'all' ? { namespace, all: true } : { namespace, ids }, signal });
  }

  rag(namespace: string, question: string, signal?: AbortSignal) {
    return this.call<{ answer: string; backend: string | null; sources: { id: string; score: number; text: string }[] }>('/v1/rag', { body: { namespace, question }, signal, timeoutMs: 90000 });
  }
}

/** Remembers a failing server for a minute so a dead server never slows every chat turn. */
export class ServerBreaker {
  private until = 0;
  constructor(private coolMs = 60000, private now = () => Date.now()) {}
  open() { return this.now() < this.until; }
  trip() { this.until = this.now() + this.coolMs; }
  reset() { this.until = 0; }
}

/** Wraps an embedder so failures trip the breaker; while open the embedder refuses at once. */
export function guardedEmbedder(inner: Embedder, breaker: ServerBreaker): Embedder {
  return async (texts, signal) => {
    if (breaker.open()) throw new AbudServerError('ABUD Server sedang dijeda');
    try {
      const v = await inner(texts, signal);
      breaker.reset();
      return v;
    } catch (e) {
      if (!signal?.aborted) breaker.trip();
      throw e;
    }
  };
}
