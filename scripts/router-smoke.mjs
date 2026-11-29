// End-to-end in Electron with a MOCK OpenAI-compatible server standing in for 9Router (not the real
// 9Router or any real model). Checks: enabling asks one native confirmation; a plain chat goes to the
// configured URL with the combo name; the provider indicator says 9router; when the mock is down and no
// Groq key exists, ABUD says why instead of inventing an answer. Uses ABUD_TEST_DATA, never the real profile.
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-router-"));
const seen = [];
const server = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    seen.push({ url: req.url, body: JSON.parse(body || "{}") });
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "Halo Bos, ini jawaban dari combo tiruan." } }] })}\n\ndata: [DONE]\n\n`);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ dialog }) => { globalThis.__dialogs = []; dialog.showMessageBox = async (_w, o) => { globalThis.__dialogs.push((o ?? _w).title); return { response: 1, checkboxChecked: false }; }; });
  const providers = [];
  await pc.exposeFunction("__provider", (p) => providers.push(p));
  await pc.evaluate(() => window.abud.subscribe((e) => { if (e?.type === "provider") window.__provider(e.provider); }));
  const bad = await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); try { await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, routerEnabled: true, routerBaseUrl: "http://router.example.com/v1" } }); return "saved"; } catch (e) { return String(e.message); } });
  assert.match(bad, /https/, "plain http to the internet is refused: " + bad);
  await pc.evaluate(async (port) => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, routerEnabled: true, routerBaseUrl: `http://127.0.0.1:${port}/v1`, routerModel: "Abud-Combo" } }); }, port);
  const dialogs = await app.evaluate(() => globalThis.__dialogs);
  assert.deepEqual(dialogs.filter((t) => /9Router/.test(t)), ["9Router · AI utama"], "one native confirmation");
  const ask = (text) => pc.evaluate(async (text) => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text }); }, text);
  const answer = await ask("halo, apa kabar hari ini?");
  assert.match(answer, /combo tiruan/, answer);
  assert.equal(seen.length >= 1, true);
  assert.equal(seen.at(-1).url, "/v1/chat/completions");
  assert.equal(seen.at(-1).body.model, "Abud-Combo");
  await pc.waitForTimeout(300);
  assert.ok(providers.includes("9router"), "provider indicator: " + providers.join(","));
  await new Promise((r) => server.close(r));
  const down = await ask("ceritain sedikit soal sejarah kopi dong").catch((e) => String(e.message));
  assert.doesNotMatch(down, /combo tiruan/);
  assert.match(down, /9Router/, "says 9Router failed: " + down);
  console.log("PASS: 9Router in Electron against a mock OpenAI-compatible server: http to the internet refused, one native confirmation, chat answered via /v1/chat/completions with model Abud-Combo, provider indicator 9router, and with the server down ABUD reports the 9Router failure instead of answering. Mock server only; real 9Router and Groq fallback with a real key are not exercised here.");
} finally {
  await app?.close();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
