// Recent thread history for the prompt, limited by an estimated token budget.
//
// Concept from Mastra (Apache-2.0, Copyright (c) 2025 Kepler Software, Inc.):
// `lastMessages` message history plus the TokenLimiter processor
// (docs/memory/message-history.mdx, packages/core/src/processors). Modified: a
// character-based token estimate (no tokenizer download), whole user/assistant
// pairs only, skips interrupted/screenshot/credential-looking turns and ABUD's
// local-result envelope, stops at an explicit topic start. See third-party/mastra/NOTICE.md.
import { sensitiveClipboard } from '../clipboard-intelligence';

export type HistoryMessage = { role: 'user' | 'assistant'; content: string; interrupted?: boolean; screenshot?: string; cloudTopicStart?: boolean };
export type HistoryOptions = { lastMessages?: number; tokenBudget?: number; include?: (m: HistoryMessage) => boolean };

/** Rough token estimate that works for Indonesian and English without a tokenizer. */
export const estimateTokens = (s: string) => Math.ceil(s.length / 3.6) + 4;

export function threadHistory(messages: readonly HistoryMessage[], opts: HistoryOptions = {}): { role: 'user' | 'assistant'; content: string }[] {
  const limit = Math.max(2, Math.min(opts.lastMessages ?? 20, 60));
  let budget = Math.max(200, opts.tokenBudget ?? 3000);
  const ok = (m: HistoryMessage | undefined) =>
    !!m && typeof m.content === 'string' && !!m.content.trim() && !m.interrupted && !m.screenshot && !m.content.startsWith('ABUD_LOCAL_RESULT_V1') && !sensitiveClipboard(m.content) && (opts.include?.(m) ?? true);
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  // Walk back over user→assistant pairs; a pair that fails a check is skipped, not a hard stop,
  // so one local tool result in the middle no longer erases everything before it.
  for (let i = messages.length - 1; i >= 1 && out.length < limit; i--) {
    const a = messages[i], u = messages[i - 1];
    if (a?.role !== 'assistant' || u?.role !== 'user') continue;
    i--;
    if (!ok(a) || !ok(u)) {
      if (u?.cloudTopicStart) break;
      continue;
    }
    const cost = estimateTokens(u.content) + estimateTokens(a.content);
    if (cost > budget) break;
    out.unshift({ role: 'user', content: u.content }, { role: 'assistant', content: a.content });
    budget -= cost;
    if (u.cloudTopicStart) break;
  }
  return out;
}
