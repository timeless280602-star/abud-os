// End-to-end: the real ABUD desktop (Electron, temp profile) talking to the real ABUD Server
// (python -m abud_server, FastAPI + uvicorn) with a MOCK OpenAI-compatible upstream standing in for
// 9Router. vLLM is configured at a dead address on purpose, so the server must fall back to the
// upstream. With ABUD_TEST_DATABASE_URL / ABUD_TEST_REDIS_URL the server uses real PostgreSQL+pgvector
// and Redis; otherwise its in-memory store and cache. No real model or GPU is exercised here.
//
//   ABUD_SERVER_PYTHON=server/.venv/bin/python xvfb-run -a npm run test:abud-server
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(), "abud-server-smoke-"));
const seen = [];
const upstream = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const parsed = JSON.parse(body || "{}");
    seen.push({ url: req.url, auth: req.headers.authorization, body: parsed });
    res.writeHead(200, { "content-type": "text/event-stream" });
    const say = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    say({ id: "u1", model: parsed.model, choices: [{ index: 0, delta: { content: "Siap Bos, ini jawaban " } }] });
    say({ id: "u1", model: parsed.model, choices: [{ index: 0, delta: { content: "lewat ABUD Server." }, finish_reason: "stop" }] });
    say({ id: "u1", model: parsed.model, choices: [], usage: { prompt_tokens: 20, completion_tokens: 6, total_tokens: 26 } });
    res.end("data: [DONE]\n\n");
  });
});
await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
const upPort = upstream.address().port;
const port = 18000 + Math.floor(Math.random() * 1000);
const token = randomBytes(32).toString("base64url");
const base = `http://127.0.0.1:${port}`;
const log = [];
const py = spawn(process.env.ABUD_SERVER_PYTHON || "python3", ["-m", "abud_server"], {
  cwd: "server",
  env: {
    ...process.env, ABUD_SERVER_TOKEN: token, ABUD_PORT: String(port), ABUD_DATA_DIR: join(root, "server"),
    ABUD_CHAT_ORDER: "vllm,upstream", ABUD_VLLM_URL: "http://127.0.0.1:9/v1", ABUD_UPSTREAM_URL: `http://127.0.0.1:${upPort}/v1`,
    ABUD_UPSTREAM_KEY: "upstream-key", ABUD_UPSTREAM_MODEL: "Abud-Combo", ABUD_EMBED_BACKEND: "hash",
    ABUD_DATABASE_URL: process.env.ABUD_TEST_DATABASE_URL || "", ABUD_REDIS_URL: process.env.ABUD_TEST_REDIS_URL || "",
    ABUD_VECTOR_TABLE: "smoke_" + randomBytes(4).toString("hex"),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
py.stdout.on("data", (d) => log.push(String(d)));
py.stderr.on("data", (d) => log.push(String(d)));
const api = async (path, body) => {
  const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json(), headers: r.headers };
};
let app;
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + "/health")).ok) break; } catch { /* starting */ }
    if (i > 100 || py.exitCode !== null) throw Error("ABUD Server did not start:\n" + log.join(""));
    await new Promise((r) => setTimeout(r, 200));
  }
  const status = (await api("/v1/status")).body;
  assert.deepEqual(status.backends.map((b) => [b.name, b.ok]), [["vllm", false], ["upstream", true]]);
  assert.equal((await fetch(base + "/v1/status")).status, 401, "no token, no access");

  // Vector memory + LangChain RAG straight through the HTTP API.
  const ns = "owner:smoke";
  const up = await api("/v1/memory/upsert", { namespace: ns, items: [
    { id: "wifi", text: "Password wifi tamu di rumah adalah melati123" },
    { id: "mobil", text: "Servis mobil Avanza berikutnya tanggal 3 Maret di bengkel Sinar" } ] });
  assert.equal(up.body.upserted, 2);
  const hits = (await api("/v1/memory/search", { namespace: ns, query: "password wifi tamu", k: 1 })).body.hits;
  assert.equal(hits[0].id, "wifi");
  const rag = await api("/v1/rag", { namespace: ns, question: "apa password wifi tamu?", k: 1 });
  assert.equal(rag.body.sources[0].id, "wifi");
  assert.equal(rag.body.backend, "upstream");
  assert.match(seen.at(-1).body.messages[0].content, /melati123/, "RAG prompt carries the retrieved note");
  assert.equal(seen.at(-1).auth, "Bearer upstream-key");

  // Desktop app: ABUD Server for memory, and its /v1 as the chat endpoint in the 9Router slot.
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: join(root, "app") } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await pc.waitForTimeout(1500);
  // Headless Linux has no OS keyring; a test vault stands in (as in connect-smoke) so keys can be saved.
  await app.evaluate(({ safeStorage }) => {
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "test-vault";
    safeStorage.encryptString = (s) => Buffer.from("TEST:" + s);
    safeStorage.decryptString = (b) => b.toString().slice(5);
  });
  await app.evaluate(({ dialog }) => { globalThis.__dialogs = []; dialog.showMessageBox = async (_w, o) => { globalThis.__dialogs.push((o ?? _w).message); return { response: 1, checkboxChecked: false }; }; });
  const save = (extra, keys = {}) => pc.evaluate(async ({ extra, keys }) => { const s = await window.abud.call("snapshot"); try { await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, ...extra }, ...keys }); return "saved"; } catch (e) { return String(e.message); } }, { extra, keys });
  assert.match(await save({ abudServerEnabled: true, abudServerUrl: "http://203.0.113.9:8765" }, { abudServerKey: token }), /https/);
  assert.match(await save({ abudServerEnabled: true, abudServerUrl: base }), /Token ABUD Server belum diisi/);
  assert.equal(await save({ abudServerEnabled: true, abudServerUrl: base, routerEnabled: true, routerBaseUrl: base + "/v1", routerModel: "abud-local", crossChatRecall: true },
    { abudServerKey: token, routerKey: token }), "saved");
  const dialogs = await app.evaluate(() => globalThis.__dialogs);
  assert.ok(dialogs.some((m) => /ABUD Server terhubung/.test(m)), "probe saw the live server: " + dialogs.join(" | "));
  const snap = await pc.evaluate(() => window.abud.call("snapshot"));
  assert.equal(snap.hasAbudServerKey, true);
  assert.ok(!JSON.stringify(snap).includes(token), "token never reaches the renderer");
  const ask = (text) => pc.evaluate(async (text) => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text }); }, text);
  const before = seen.length;
  const a1 = await ask("servis mobil avanza saya tanggal 3 maret di bengkel sinar, menurutmu sekalian ganti oli nggak?");
  assert.match(a1, /lewat ABUD Server/, a1);
  const a2 = await ask("kapan servis mobil avanza saya?");
  assert.match(a2, /lewat ABUD Server/, a2);
  const chats = seen.slice(before).filter((s) => s.url === "/v1/chat/completions");
  assert.ok(chats.length >= 2, "desktop chat reached the upstream through the server");
  assert.ok(chats.every((c) => c.body.model === "Abud-Combo"), "abud-local alias resolved to the upstream combo");
  const embedCalls = log.join("").match(/POST \/v1\/embeddings/g)?.length ?? 0;
  assert.ok(embedCalls >= 2, "cross-chat recall asked the server for embeddings (query + candidates): " + embedCalls);
  const recallPrompt = chats.at(-1).body.messages.map((m) => typeof m.content === "string" ? m.content : "").join("\n");
  assert.match(recallPrompt, /bengkel sinar/i, "second chat recalled the first one");
  const final = (await api("/v1/status")).body;
  console.log(`PASS: ABUD Server (${final.vectors.name} + ${final.cache.name} cache) started from python -m abud_server; token required; vLLM dead so chat fell back to the mock 9Router upstream; vector memory search and LangChain RAG returned the right note with its source; the Electron app refused plain http to the internet and a missing token, probed the live server, kept the token out of the renderer, chatted through the server's /v1 with alias abud-local → Abud-Combo, and its cross-chat recall used ${embedCalls} server embedding calls and recalled the earlier chat. Mock upstream only; no real vLLM, transformers model or GPU exercised.`);
} finally {
  await app?.close().catch(() => {});
  py.kill("SIGTERM");
  upstream.close();
  rmSync(root, { recursive: true, force: true });
}
