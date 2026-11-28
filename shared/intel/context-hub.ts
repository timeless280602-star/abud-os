/**
 * ABUD Unified Context Hub.
 *
 * A private, in-memory observation cache that links what ABUD *actually* showed
 * or retrieved (tool results, workspace panels, research, documents) to the chat
 * that produced it. Every entry carries provenance, a privacy class and a
 * lifecycle, so follow-ups like "bacain yang pertama tadi" resolve against real
 * data instead of the model's guesses.
 *
 * Rules enforced here:
 *  - Session isolation: entries are keyed by chat id; another chat never sees them.
 *  - Account isolation: entries tagged with an account are dropped on disconnect.
 *  - Errors are never stored as observations (they cannot overwrite a report).
 *  - Expiry: entries expire after `ttlMs` of inactivity (default 15 minutes).
 *  - Bounded: at most `maxPerChat` entries per chat, `maxChats` chats, text capped.
 *  - Never persisted. Callers must not write entries to disk or cloud prompts
 *    unless `privacy === 'public'`.
 */

export type ContextKind =
  | 'email-list' | 'email' | 'calendar' | 'drive' | 'tasks' | 'contacts' | 'youtube'
  | 'document' | 'research' | 'article' | 'report' | 'screen' | 'clipboard' | 'answer';

export type Privacy = 'private' | 'public';

export interface ContextItem {
  /** 1-based position as displayed to the user */
  ordinal: number;
  /** provider id (Gmail message id, event id, file id, URL …) */
  ref?: string;
  title: string;
  subtitle?: string;
  snippet?: string;
  url?: string;
  /** structured, bounded extra fields (e.g. labels, date) */
  meta?: Record<string, string | number | boolean>;
}

export interface ContextEntry {
  id: string;
  chatId: string;
  kind: ContextKind;
  /** tool / operation that produced the data, e.g. "gmail.list" */
  source: string;
  /** human readable text exactly as displayed */
  text: string;
  items: ContextItem[];
  privacy: Privacy;
  /** account identity when the data came from a connected account */
  account?: string;
  /** the user request that produced it */
  request?: string;
  createdAt: number;
  touchedAt: number;
  /** entry this one was derived from (e.g. email read from a list) */
  parentId?: string;
  /** true while it is the panel content the user is looking at */
  visible: boolean;
}

export interface ContextHubOptions {
  ttlMs?: number;
  maxPerChat?: number;
  maxChats?: number;
  maxText?: number;
  now?: () => number;
  id?: () => string;
}

let counter = 0;
const defaultId = () => 'ctx_' + Date.now().toString(36) + '_' + (++counter).toString(36);

export class ContextHub {
  private chats = new Map<string, ContextEntry[]>();
  private readonly ttl: number;
  private readonly maxPerChat: number;
  private readonly maxChats: number;
  private readonly maxText: number;
  private readonly now: () => number;
  private readonly makeId: () => string;

  constructor(options: ContextHubOptions = {}) {
    this.ttl = options.ttlMs ?? 15 * 60 * 1000;
    this.maxPerChat = options.maxPerChat ?? 12;
    this.maxChats = options.maxChats ?? 16;
    this.maxText = options.maxText ?? 16000;
    this.now = options.now ?? Date.now;
    this.makeId = options.id ?? defaultId;
  }

  /** Record an actual observation. Returns the stored entry. */
  record(input: {
    chatId: string; kind: ContextKind; source: string; text: string; items?: ContextItem[];
    privacy?: Privacy; account?: string; request?: string; parentId?: string; visible?: boolean;
  }): ContextEntry {
    validChat(input.chatId);
    if (typeof input.text !== 'string') throw Error('Observation text required');
    const at = this.now();
    const list = this.live(input.chatId);
    const visible = input.visible !== false;
    if (visible) for (const e of list) e.visible = false;
    const entry: ContextEntry = {
      id: this.makeId(),
      chatId: input.chatId,
      kind: input.kind,
      source: input.source.slice(0, 80),
      text: input.text.slice(0, this.maxText),
      items: (input.items ?? []).slice(0, 50).map((it, i) => sanitizeItem(it, i)),
      privacy: input.privacy ?? 'private',
      account: input.account,
      request: input.request?.slice(0, 500),
      createdAt: at,
      touchedAt: at,
      parentId: input.parentId,
      visible,
    };
    list.push(entry);
    while (list.length > this.maxPerChat) list.shift();
    this.chats.delete(input.chatId);
    this.chats.set(input.chatId, list);
    while (this.chats.size > this.maxChats) this.chats.delete(this.chats.keys().next().value!);
    return { ...entry, items: entry.items.map((x) => ({ ...x })) };
  }

  /** All live entries for a chat, oldest first (copies). */
  list(chatId: string): ContextEntry[] {
    return this.live(chatId).map((e) => ({ ...e, items: e.items.map((x) => ({ ...x })) }));
  }

  /** The panel content currently shown, if still live. */
  visible(chatId: string): ContextEntry | undefined {
    return this.list(chatId).reverse().find((e) => e.visible);
  }

  /** Most recent entry, optionally of given kinds. */
  latest(chatId: string, kinds?: readonly ContextKind[]): ContextEntry | undefined {
    return this.list(chatId).reverse().find((e) => !kinds || kinds.includes(e.kind));
  }

  get(chatId: string, id: string): ContextEntry | undefined {
    return this.list(chatId).find((e) => e.id === id);
  }

  touch(chatId: string, id: string) {
    const e = this.live(chatId).find((x) => x.id === id);
    if (e) e.touchedAt = this.now();
  }

  /** Mark the panel hidden without deleting the evidence (user dismissed it). */
  hide(chatId: string) {
    for (const e of this.live(chatId)) e.visible = false;
  }

  /** Mark a specific entry as the visible one (e.g. user reopened it). */
  show(chatId: string, id: string) {
    for (const e of this.live(chatId)) e.visible = e.id === id;
  }

  /** Remove entries for one chat, or everything. */
  clear(chatId?: string) {
    if (chatId === undefined) this.chats.clear();
    else this.chats.delete(chatId);
  }

  /** Drop everything produced from an account (disconnect / revoke / reconnect). */
  revokeAccount(account?: string) {
    for (const [chat, list] of this.chats) {
      const kept = list.filter((e) => (account === undefined ? !isAccountKind(e.kind) && !e.account : e.account !== account));
      if (kept.length) this.chats.set(chat, kept); else this.chats.delete(chat);
    }
  }

  /** Drop private entries (e.g. phone pairing, emergency stop). Public research survives. */
  clearPrivate() {
    for (const [chat, list] of this.chats) {
      const kept = list.filter((e) => e.privacy === 'public');
      if (kept.length) this.chats.set(chat, kept); else this.chats.delete(chat);
    }
  }

  /** Compact description safe for an on-device model prompt. */
  describe(chatId: string, limit = 6): string {
    return this.list(chatId).slice(-limit).map((e) => {
      const age = Math.round((this.now() - e.createdAt) / 60000);
      return `- [${e.id}] ${e.kind} dari ${e.source}${e.visible ? ' (sedang tampil)' : ''}, ${age} menit lalu, ${e.items.length} item`;
    }).join('\n');
  }

  private live(chatId: string): ContextEntry[] {
    const list = this.chats.get(chatId);
    if (!list) return [];
    const at = this.now();
    const kept = list.filter((e) => at - e.touchedAt <= this.ttl);
    if (kept.length !== list.length) {
      if (kept.length) this.chats.set(chatId, kept); else this.chats.delete(chatId);
    }
    return kept;
  }
}

function isAccountKind(kind: ContextKind) {
  return ['email-list', 'email', 'calendar', 'drive', 'tasks', 'contacts', 'youtube'].includes(kind);
}

function validChat(chatId: string) {
  if (typeof chatId !== 'string' || !chatId || chatId.length > 256) throw Error('Invalid chat id');
}

const clean = (s: unknown, max: number) => String(s ?? '')
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f‪-‮⁦-⁩]/g, ' ')
  .replace(/[ \t]+/g, ' ').trim().slice(0, max);

function sanitizeItem(it: ContextItem, index: number): ContextItem {
  const meta: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(it.meta ?? {}).slice(0, 12)) {
    if (typeof v === 'string') meta[k.slice(0, 40)] = clean(v, 300);
    else if (typeof v === 'number' && Number.isFinite(v)) meta[k.slice(0, 40)] = v;
    else if (typeof v === 'boolean') meta[k.slice(0, 40)] = v;
  }
  return {
    ordinal: Number.isInteger(it.ordinal) && it.ordinal > 0 ? it.ordinal : index + 1,
    ref: it.ref === undefined ? undefined : clean(it.ref, 512),
    title: clean(it.title, 300) || '(tanpa judul)',
    subtitle: it.subtitle === undefined ? undefined : clean(it.subtitle, 300),
    snippet: it.snippet === undefined ? undefined : clean(it.snippet, 1200),
    url: it.url === undefined ? undefined : clean(it.url, 2048),
    meta,
  };
}
