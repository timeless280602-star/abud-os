// SENTINEL end to end in Electron (about 3 minutes): a watched local server goes down and comes back; the
// real monitor timer (every 30 s, site checked every minute) puts "tidak bisa diakses" and "pulih" in the Inbox.
// A local HTTP server only; no real website, no Mac or Windows PC.
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-sentinel-"));
let healthy = true;
const server = createServer((req, res) => { res.writeHead(healthy ? 200 : 503); res.end(); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/health`;
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root, OLLAMA_HOST: "127.0.0.1:9" } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await pc.waitForTimeout(1500);
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false } }); });
  const added = await pc.evaluate((u) => window.abud.call("monitorFromText", "pantau server " + u + " tiap 1 menit"), url);
  assert.match(added.probe, /✓ HTTP 200/);
  healthy = false;
  const inbox = () => pc.evaluate(() => window.abud.call("inboxList")).then((r) => r.items.map((i) => i.title + " · " + i.detail));
  const until = async (re, ms) => { const end = Date.now() + ms; while (Date.now() < end) { const items = await inbox(); if (items.some((t) => re.test(t))) return items; await pc.waitForTimeout(5000); } throw Error("timeout waiting for " + re + ": " + JSON.stringify(await inbox())); };
  const t0 = Date.now();
  const downItems = await until(/Situs tidak bisa diakses/, 200000);
  assert.ok(downItems.some((t) => /HTTP 503/.test(t)), JSON.stringify(downItems));
  const downAfter = Math.round((Date.now() - t0) / 1000);
  healthy = true;
  await until(/Situs pulih/, 120000);
  console.log(`PASS: SENTINEL in Electron: the real monitor timer reported the watched server down after 2 failed checks (${downAfter} s) and recovered, both in the Inbox. Local HTTP server, Linux/X11.`);
} finally {
  await Promise.race([app?.close().catch(() => undefined), new Promise((r) => setTimeout(r, 15000))]);
  server.closeAllConnections?.(); server.close();
}
