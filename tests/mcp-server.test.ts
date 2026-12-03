import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startMcpServer, tokenMatches, localCaller, clientConfig, newMcpToken, type RunningMcp } from '../electron/mcp-server';

const notes: { title: string; body: string }[] = [];
const bridge = {
  ask: async (t: string) => 'ABUD: ' + t,
  searchNotes: async (q: string) => JSON.stringify(notes.filter((n) => n.title.includes(q))),
  createNote: async (title: string, body: string) => { notes.push({ title, body }); return 'tersimpan'; },
  reminders: async () => '[]',
  setReminder: async (when: string) => { if (!/T/.test(when)) throw Error('waktu tidak valid'); return 'ok'; },
  status: async () => 'ABUD 1.0',
};

describe('RC31 ABUD as MCP server (SKL-08)', () => {
  const token = newMcpToken();
  let srv: RunningMcp;
  const calls: string[] = [];
  beforeAll(async () => { srv = await startMcpServer(bridge, { port: 0, token, version: '1.0.0-test', onCall: (m) => calls.push(m) }); });
  afterAll(async () => { await srv?.close(); });
  const client = async (tok = token) => {
    const c = new Client({ name: 't', version: '1' });
    await c.connect(new StreamableHTTPClientTransport(new URL(srv.url), { requestInit: { headers: { Authorization: 'Bearer ' + tok } } }));
    return c;
  };
  it('lists tools and runs them through the bridge', async () => {
    const c = await client();
    const tools = (await c.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(['abud_ask', 'abud_note_create', 'abud_notes_search', 'abud_reminder_set', 'abud_reminders', 'abud_status']);
    const r = await c.callTool({ name: 'abud_ask', arguments: { message: 'halo' } });
    expect((r.content as any)[0].text).toBe('ABUD: halo');
    await c.callTool({ name: 'abud_note_create', arguments: { title: 'Belanja', body: 'susu' } });
    expect((await c.callTool({ name: 'abud_notes_search', arguments: { query: 'Bel' } }) as any).content[0].text).toContain('susu');
    const bad = await c.callTool({ name: 'abud_reminder_set', arguments: { when: 'besok', title: 'x' } }) as any;
    expect(bad.isError).toBe(true);
    expect(calls).toContain('tools/call');
    await c.close();
  });
  it('refuses a wrong token, a browser origin and a non-loopback host', async () => {
    await expect(client('salah')).rejects.toThrow();
    const res = await fetch(srv.url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, Origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(403);
    expect(localCaller({ headers: { host: 'evil.example:8765' } }, 8765)).toBe(false);
    expect(localCaller({ headers: { host: '127.0.0.1:8765' } }, 8765)).toBe(true);
    expect(tokenMatches('Bearer abc', 'abc')).toBe(true);
    expect(tokenMatches('Bearer abd', 'abc')).toBe(false);
    expect(tokenMatches(undefined, 'abc')).toBe(false);
  });
  it('gives ready-to-paste client configs', () => {
    const c = clientConfig('http://127.0.0.1:8765/mcp', 'T');
    expect(c.claudeCode).toContain('--transport http abud http://127.0.0.1:8765/mcp');
    expect(JSON.parse(c.claudeDesktop).mcpServers.abud.args).toContain('mcp-remote');
  });
});
