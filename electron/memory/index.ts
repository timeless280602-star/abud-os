// ABUD memory facade, modelled on Mastra's Memory class (Apache-2.0): one object
// that gives each turn its working memory, recalled messages and history, and
// absorbs what the turn taught. Facts the owner states explicitly stay in
// PersonalMemory (personal-memory.bin); this layer adds the model-maintained
// profile and cross-conversation recall, and never needs Ollama.
import { join } from 'node:path';
import { recall, recallBlock, type Embedder, type RecallHit, type RecallThread } from './recall';
import {
  WorkingMemoryStore,
  acceptWorkingMemory,
  extractUserFacts,
  extractWorkingMemoryContent,
  isEmptyTemplate,
  mergeField,
  removeFromWorkingMemory,
  removeWorkingMemoryTags,
  workingMemoryInstruction,
  type MemoryVault,
} from './working-memory';

export * from './working-memory';
export * from './recall';
export * from './thread-history';

export type MemoryContextOptions = {
  query: string;
  threadId?: string;
  threads?: readonly RecallThread[];
  /** Messages of the current thread already sent as history, excluded from recall. */
  historyCount?: number;
  workingMemory?: boolean;
  canUpdate?: boolean;
  semanticRecall?: boolean;
  topK?: number;
  messageRange?: number;
  budget?: number;
  embedder?: Embedder;
  signal?: AbortSignal;
};

export class AbudMemory {
  readonly working: WorkingMemoryStore;
  constructor(
    dir: string,
    vault?: MemoryVault,
    private resourceId = 'owner',
    clock = () => new Date(),
  ) {
    this.working = new WorkingMemoryStore(join(dir, 'working-memory.bin'), vault, clock);
  }

  profile(): string {
    try {
      const p = this.working.get(this.resourceId);
      return p && !isEmptyTemplate(p) ? p : '';
    } catch {
      return '';
    }
  }

  /** Lines with a value, for "apa yang kamu ingat tentang aku". */
  profileLines(): string[] {
    return this.profile()
      .split('\n')
      .map(l => /^\s*[-*]\s*\*\*([^*]+)\*\*\s*:\s*(.+)$/.exec(l))
      .filter((m): m is RegExpExecArray => !!m && !!m[2].trim())
      .map(m => `${m[1]}: ${m[2].trim()}`);
  }

  /** Deterministic: durable facts in the user's own message go to the profile even if the model never writes a tag. */
  observeUser(text: string): boolean {
    const facts = extractUserFacts(text);
    if (!facts.length) return false;
    try {
      let p = this.working.get(this.resourceId);
      for (const f of facts) p = mergeField(p, f.field, f.value);
      return this.working.set(this.resourceId, p);
    } catch {
      return false;
    }
  }

  /** An explicit "ingat ya, …": typed facts go to their field, anything else to Fakta. */
  remember(fact: string): boolean {
    if (this.observeUser(fact)) return true;
    try {
      const before = this.working.get(this.resourceId);
      const after = mergeField(before, 'Fakta', fact);
      return after !== before && this.working.set(this.resourceId, after);
    } catch {
      return false;
    }
  }

  /** Strips the model's <working_memory> block from a reply and stores it when valid. */
  absorbReply(reply: string): string {
    const proposed = extractWorkingMemoryContent(reply);
    if (proposed !== null) {
      const accepted = acceptWorkingMemory(proposed);
      if (accepted) {
        try {
          this.working.set(this.resourceId, accepted);
        } catch {
          /* a failed save must not break the answer */
        }
      }
    }
    return proposed === null && !reply.includes('<working_memory>') ? reply : removeWorkingMemoryTags(reply);
  }

  forget(needle: string): number {
    try {
      const { content, removed } = removeFromWorkingMemory(this.working.get(this.resourceId), needle);
      if (removed) this.working.set(this.resourceId, content);
      return removed;
    } catch {
      return 0;
    }
  }

  clear(): number {
    const n = this.profileLines().length;
    try {
      this.working.clear(this.resourceId);
    } catch {
      return 0;
    }
    return n;
  }

  async recall(opts: MemoryContextOptions): Promise<RecallHit[]> {
    if (!opts.threads?.length) return [];
    return recall(opts.threads, opts.query, {
      topK: opts.topK ?? 3,
      messageRange: opts.messageRange ?? 1,
      excludeRecentOf: opts.threadId ? { threadId: opts.threadId, count: opts.historyCount ?? 0 } : undefined,
      embedder: opts.embedder,
      signal: opts.signal,
    });
  }

  /** System-prompt block for this turn. Never throws; an empty string means nothing to add. */
  async context(opts: MemoryContextOptions): Promise<string> {
    const parts: string[] = [];
    if (opts.workingMemory !== false) parts.push(workingMemoryInstruction(this.profile(), { canUpdate: opts.canUpdate !== false }));
    if (opts.semanticRecall !== false) {
      try {
        const block = recallBlock(await this.recall(opts), opts.budget ?? 2400);
        if (block) parts.push(block);
      } catch {
        opts.signal?.throwIfAborted();
      }
    }
    return parts.join('\n\n');
  }
}
