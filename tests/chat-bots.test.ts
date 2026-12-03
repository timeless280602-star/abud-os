import { describe, expect, it, vi } from 'vitest';
import { PairCode, RateLimit, splitMessage, handleIncoming, TelegramBot, DiscordBot, validToken, type BotEntry } from '../electron/chat-bots';

const deps = (pair = new PairCode()) => ({ ask: vi.fn(async (_k: string, t: string) => 'jawab: ' + t), pair, onPaired: vi.fn() });

describe('chat bots (SKL-07)', () => {
  it('validates token shapes', () => {
    // Fake tokens are assembled at runtime so secret scanners do not mistake them for real ones.
    expect(validToken('telegram', '123456789:' + 'AA' + 'x'.repeat(33))).toBe(true);
    expect(validToken('telegram', 'nope')).toBe(false);
    expect(validToken('discord', ['y'.repeat(24), 'z'.repeat(6), 'w'.repeat(38)].join('.'))).toBe(true);
  });
  it('pairs only with the current code, once, then answers only the owner', async () => {
    let now = 0; const pair = new PairCode(() => now); const code = pair.fresh(); const d = deps(pair);
    const e: BotEntry = { token: 't' }, lim = new RateLimit();
    expect(await handleIncoming('telegram', e, '1', 'x', 'halo', d, lim)).toBeUndefined();
    expect(await handleIncoming('telegram', e, '1', 'x', '/start 000000', d, lim)).toContain('salah');
    expect(await handleIncoming('telegram', e, '1', 'bara', '/start ' + code, d, lim)).toContain('Terhubung');
    expect(e.owner).toBe('1'); expect(d.onPaired).toHaveBeenCalledOnce();
    expect(await handleIncoming('telegram', e, '2', 'asing', 'buka file', d, lim)).toBeUndefined();
    expect(await handleIncoming('telegram', e, '1', 'bara', 'cuaca?', d, lim)).toBe('jawab: cuaca?');
    expect(d.ask).toHaveBeenCalledTimes(1);
    const c2 = pair.fresh(); now = 11 * 60_000;
    expect(pair.take(c2)).toBe(false);
  });
  it('rate limits and splits long replies', () => {
    let now = 0; const l = new RateLimit(2, 1000, () => now);
    expect([l.allow(), l.allow(), l.allow()]).toEqual([true, true, false]);
    now = 1001; expect(l.allow()).toBe(true);
    const parts = splitMessage('a '.repeat(3000), 1000);
    expect(parts.every((p) => p.length <= 1000)).toBe(true);
    expect(parts.length).toBeLessThanOrEqual(5);
  });
  it('telegram: ignores groups, answers the owner in private, advances the offset', async () => {
    const sent: any[] = [];
    const fetch = vi.fn(async (url: string, init: any) => {
      const body = JSON.parse(init.body);
      if (url.endsWith('/getUpdates')) return new Response(JSON.stringify({ ok: true, result: [
        { update_id: 7, message: { chat: { id: 5, type: 'group' }, text: 'halo' } },
        { update_id: 8, message: { chat: { id: 5, type: 'private' }, from: { username: 'bara' }, text: 'jam berapa' } },
      ] }));
      sent.push(body); return new Response('{"ok":true}');
    });
    const entry: BotEntry = { token: 'x', owner: '5' };
    const offsets: number[] = [];
    const bot = new TelegramBot(entry, { ...deps(), fetch: fetch as any, onOffset: (n) => offsets.push(n) });
    expect(await bot.pollOnce(0)).toBe(true);
    expect(sent).toEqual([{ chat_id: 5, text: 'jawab: jam berapa' }]);
    expect(entry.offset).toBe(9); expect(offsets).toEqual([8, 9]);
  });
  it('telegram: a rejected token stops the loop', async () => {
    const bot = new TelegramBot({ token: 'x' }, { ...deps(), fetch: (async () => new Response('{}', { status: 401 })) as any });
    expect(await bot.pollOnce(0)).toBe(false);
    expect(bot.lastError).toContain('ditolak');
  });
  it('discord: identifies with DM intents and replies only to owner DMs, without pinging anyone', async () => {
    const sentWs: any[] = [], posts: any[] = [];
    const ws = { send: (s: string) => sentWs.push(JSON.parse(s)), close: vi.fn(), onmessage: null, onclose: null, onerror: null };
    const fetch = vi.fn(async (url: string, init: any) => { posts.push([url, JSON.parse(init.body)]); return new Response('{}'); });
    const bot = new DiscordBot({ token: 'tok', owner: '42' }, { ...deps(), fetch: fetch as any }, () => ws as any);
    bot.start();
    await bot.onGateway({ op: 10, d: { heartbeat_interval: 100000 } });
    expect(sentWs[0]).toMatchObject({ op: 2, d: { token: 'tok', intents: (1 << 12) | (1 << 15) } });
    await bot.onGateway({ op: 0, t: 'MESSAGE_CREATE', s: 3, d: { guild_id: 'g', channel_id: 'c', content: 'hai', author: { id: '42' } } });
    await bot.onGateway({ op: 0, t: 'MESSAGE_CREATE', s: 4, d: { channel_id: 'c', content: 'hai', author: { id: '99' } } });
    await bot.onGateway({ op: 0, t: 'MESSAGE_CREATE', s: 5, d: { channel_id: 'c1', content: 'hai', author: { id: '42', username: 'bara' } } });
    expect(posts).toEqual([['https://discord.com/api/v10/channels/c1/messages', { content: 'jawab: hai', allowed_mentions: { parse: [] } }]]);
    await bot.onGateway({ op: 1 });
    expect(sentWs.at(-1)).toEqual({ op: 1, d: 5 });
    bot.stop();
  });
});
