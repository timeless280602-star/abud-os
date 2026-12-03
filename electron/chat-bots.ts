// RC34 (SKL-07): chat with ABUD from Telegram or Discord. Both connect outward from this computer (Telegram long
// polling, Discord gateway), so no public server, open port or paid service is needed. Each bot answers only the
// one account that paired with the 6-digit code shown in Settings; everyone else is ignored. Messages go through
// the same remote-chat rules as the phone, so risky actions still wait for approval on the ABUD screen.
// WhatsApp is not included: the official API needs a public webhook server and a Meta business account, and the
// unofficial libraries break WhatsApp's terms and can get the number banned.
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type BotKind = 'telegram' | 'discord';
export type BotEntry = { token: string; owner?: string; ownerName?: string; offset?: number };
export type BotConfig = Partial<Record<BotKind, BotEntry>>;
export type Vault = { available(): boolean; encrypt(s: string): Buffer; decrypt(b: Buffer): string };
export type Ask = (kind: BotKind, text: string) => Promise<string>;
export type Fetch = typeof fetch;

export const validToken = (kind: BotKind, token: string) =>
  kind === 'telegram' ? /^\d{5,12}:[A-Za-z0-9_-]{30,50}$/.test(token) : /^[A-Za-z0-9_-]{20,40}\.[A-Za-z0-9_-]{4,10}\.[A-Za-z0-9_-]{20,60}$/.test(token);

export class BotVault {
  constructor(private file: string, private vault: Vault) {}
  load(): BotConfig {
    if (!existsSync(this.file)) return {};
    try { return JSON.parse(this.vault.decrypt(readFileSync(this.file))) as BotConfig; } catch { return {}; }
  }
  save(c: BotConfig) {
    if (!this.vault.available()) throw Error('Penyimpanan aman OS tidak tersedia; token bot tidak disimpan.');
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, this.vault.encrypt(JSON.stringify(c)), { mode: 0o600 });
  }
}

/** One pairing code for both bots, valid 10 minutes. */
export class PairCode {
  private code = ''; private until = 0;
  constructor(private clock = () => Date.now()) {}
  fresh(): string { this.code = String(randomInt(100000, 1000000)); this.until = this.clock() + 10 * 60_000; return this.code; }
  current(): string | undefined { return this.code && this.clock() < this.until ? this.code : undefined; }
  /** "/start 123456", "pair 123456" or just "123456". The code works once. */
  take(text: string): boolean {
    const m = /^(?:\/start\s+|!?pair\s+|\/pair\s+)?(\d{6})$/i.exec(String(text ?? '').trim());
    const ok = !!m && !!this.current() && m[1] === this.code;
    if (ok) { this.code = ''; this.until = 0; }
    return ok;
  }
}

export class RateLimit {
  private times: number[] = [];
  constructor(private max = 20, private windowMs = 60_000, private clock = () => Date.now()) {}
  allow(): boolean { const now = this.clock(); this.times = this.times.filter((t) => now - t < this.windowMs); if (this.times.length >= this.max) return false; this.times.push(now); return true; }
}

export function splitMessage(text: string, max: number): string[] {
  const t = String(text ?? '').trim() || '(kosong)', out: string[] = [];
  let rest = t;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max); if (cut < max / 2) cut = rest.lastIndexOf(' ', max); if (cut < max / 2) cut = max;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out.slice(0, 5);
}

type Deps = { ask: Ask; pair: PairCode; onPaired: (kind: BotKind, owner: string, name: string) => void; onOffset?: (n: number) => void; onError?: (kind: BotKind, msg: string) => void; fetch?: Fetch };

/** Decides what to do with one incoming message; shared by both bots so the owner rule is the same. */
export async function handleIncoming(kind: BotKind, entry: BotEntry, from: string, name: string, text: string, deps: Deps, limit: RateLimit): Promise<string | undefined> {
  const t = String(text ?? '').trim().slice(0, 4000);
  if (!t) return undefined;
  if (!entry.owner) {
    if (deps.pair.take(t)) { entry.owner = from; entry.ownerName = name; deps.onPaired(kind, from, name); return 'Terhubung ke ABUD. Mulai sekarang bot ini hanya menjawab akun kamu. Tindakan berisiko tetap minta persetujuan di layar PC.'; }
    return /^\/start\b|^\d{6}$|pair/i.test(t) ? 'Kode salah atau kedaluwarsa. Buka ABUD → Pengaturan → Bot chat untuk kode baru.' : undefined;
  }
  if (from !== entry.owner) return undefined;
  if (!limit.allow()) return 'Terlalu banyak pesan dalam satu menit. Tunggu sebentar.';
  try { return await deps.ask(kind, t); } catch (e) { return 'ABUD tidak bisa menjawab: ' + String((e as Error)?.message ?? e).slice(0, 300); }
}

export class TelegramBot {
  private abort = new AbortController();
  private limit = new RateLimit();
  running = false; lastError = '';
  constructor(private entry: BotEntry, private deps: Deps) {}
  private api(method: string, body: unknown, signal?: AbortSignal) {
    return (this.deps.fetch ?? fetch)(`https://api.telegram.org/bot${this.entry.token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  }
  /** One getUpdates round; returns false when the loop should stop. */
  async pollOnce(timeout = 25): Promise<boolean> {
    const r = await this.api('getUpdates', { offset: this.entry.offset ?? 0, timeout, allowed_updates: ['message'] }, AbortSignal.any([this.abort.signal, AbortSignal.timeout((timeout + 10) * 1000)]));
    if (r.status === 401 || r.status === 404) { this.lastError = 'Token Telegram ditolak. Buat ulang di @BotFather.'; return false; }
    if (r.status === 409) { this.lastError = 'Bot ini sedang dipakai program lain (webhook/polling lain).'; return false; }
    const data = await r.json() as { ok: boolean; result?: { update_id: number; message?: { chat: { id: number; type: string }; from?: { first_name?: string; username?: string }; text?: string } }[] };
    for (const u of data.result ?? []) {
      this.entry.offset = u.update_id + 1; this.deps.onOffset?.(this.entry.offset);
      const m = u.message;
      if (!m || m.chat.type !== 'private' || typeof m.text !== 'string') continue;
      const reply = await handleIncoming('telegram', this.entry, String(m.chat.id), m.from?.username ?? m.from?.first_name ?? '', m.text, this.deps, this.limit);
      if (reply) for (const part of splitMessage(reply, 4000)) await this.api('sendMessage', { chat_id: m.chat.id, text: part }, this.abort.signal);
    }
    this.lastError = '';
    return true;
  }
  start() {
    if (this.running) return;
    this.running = true;
    void (async () => {
      let backoff = 2000;
      while (this.running) {
        try { if (!(await this.pollOnce())) { this.running = false; this.deps.onError?.('telegram', this.lastError); break; } backoff = 2000; }
        catch (e) { if (!this.running) break; this.lastError = 'Tidak bisa menghubungi Telegram: ' + String((e as Error)?.message ?? e).slice(0, 120); await new Promise((r) => setTimeout(r, backoff)); backoff = Math.min(backoff * 2, 60_000); }
      }
    })();
  }
  stop() { this.running = false; this.abort.abort(); this.abort = new AbortController(); }
}

type WS = { send(s: string): void; close(): void; onmessage: ((e: { data: unknown }) => void) | null; onclose: ((e: { code: number }) => void) | null; onerror: (() => void) | null };
const DM_INTENTS = (1 << 12) | (1 << 15); // DIRECT_MESSAGES | MESSAGE_CONTENT

export class DiscordBot {
  private ws?: WS; private beat?: ReturnType<typeof setInterval>; private seq: number | null = null;
  private limit = new RateLimit(); private retry?: ReturnType<typeof setTimeout>; private backoff = 3000;
  running = false; lastError = ''; ready = false;
  constructor(private entry: BotEntry, private deps: Deps, private connect: (url: string) => WS = (u) => new WebSocket(u) as unknown as WS) {}
  start() { if (this.running) return; this.running = true; this.open(); }
  private open() {
    const ws = this.ws = this.connect('wss://gateway.discord.gg/?v=10&encoding=json');
    ws.onmessage = (e) => { void this.onGateway(JSON.parse(String(e.data))); };
    ws.onerror = () => { this.lastError = 'Koneksi Discord terputus.'; };
    ws.onclose = (e) => {
      clearInterval(this.beat); this.ready = false;
      if (e.code === 4004) { this.lastError = 'Token Discord ditolak. Buat ulang di Discord Developer Portal.'; this.running = false; this.deps.onError?.('discord', this.lastError); return; }
      if (e.code === 4014) { this.lastError = 'Aktifkan "Message Content Intent" untuk bot ini di Discord Developer Portal → Bot.'; this.running = false; this.deps.onError?.('discord', this.lastError); return; }
      if (this.running) { this.retry = setTimeout(() => this.open(), this.backoff); this.backoff = Math.min(this.backoff * 2, 60_000); }
    };
  }
  /** Gateway payloads: hello → heartbeat + identify, dispatch → DMs only. Exposed for tests. */
  async onGateway(p: { op: number; d?: any; s?: number | null; t?: string }) {
    if (typeof p.s === 'number') this.seq = p.s;
    if (p.op === 10) {
      clearInterval(this.beat);
      this.beat = setInterval(() => this.ws?.send(JSON.stringify({ op: 1, d: this.seq })), Number(p.d?.heartbeat_interval) || 41250);
      this.ws?.send(JSON.stringify({ op: 2, d: { token: this.entry.token, intents: DM_INTENTS, properties: { os: process.platform, browser: 'abud-os', device: 'abud-os' } } }));
    } else if (p.op === 1) this.ws?.send(JSON.stringify({ op: 1, d: this.seq }));
    else if (p.op === 7 || p.op === 9) this.ws?.close();
    else if (p.op === 0 && p.t === 'READY') { this.ready = true; this.lastError = ''; this.backoff = 3000; }
    else if (p.op === 0 && p.t === 'MESSAGE_CREATE') {
      const m = p.d as { guild_id?: string; channel_id: string; content?: string; author?: { id: string; username?: string; bot?: boolean } };
      if (m.guild_id || !m.author || m.author.bot) return;
      const reply = await handleIncoming('discord', this.entry, m.author.id, m.author.username ?? '', m.content ?? '', this.deps, this.limit);
      if (reply) for (const part of splitMessage(reply, 1900)) {
        await (this.deps.fetch ?? fetch)(`https://discord.com/api/v10/channels/${encodeURIComponent(m.channel_id)}/messages`, { method: 'POST', headers: { authorization: 'Bot ' + this.entry.token, 'content-type': 'application/json' }, body: JSON.stringify({ content: part, allowed_mentions: { parse: [] } }) });
      }
    }
  }
  stop() { this.running = false; clearInterval(this.beat); clearTimeout(this.retry); try { this.ws?.close(); } catch { /* closing */ } this.ws = undefined; }
}
