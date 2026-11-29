// Mini mode (roadmap P4) in Electron with a MOCK OpenAI-compatible server standing in for 9Router (not a real
// model). Checks: the MINI button opens a second, always-on-top, frameless window; it answers through the
// normal chat path; it cannot call methods outside its list; a Guardian approval can be answered in it;
// "open full window" and close work. Runs on X11 (xvfb) so always-on-top and bounds are real window state.
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-mini-"));
const sse = (delta, finish = "stop") => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`;
const server = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const b = JSON.parse(body || "{}"); const tools = (b.tools ?? []).map((t) => t.function.name); const last = b.messages.at(-1);
    res.writeHead(200, { "content-type": "text/event-stream" });
    if (last.role === "tool") return res.end(sse({ content: "Catatan mini tersimpan." }));
    if (tools.includes("create_note")) return res.end(sse({ tool_calls: [{ index: 0, id: "call_note", type: "function", function: { name: "create_note", arguments: JSON.stringify({ title: "Mini", body: "beli kopi" }) } }] }, "tool_calls"));
    if (/simpenin/.test(JSON.stringify(b.messages.filter((m) => m.role === "user").at(-1) ?? ""))) return res.end(sse({ content: JSON.stringify({ action: "run" }) }));
    return res.end(sse({ content: "Halo dari mode mini, Bos!" }));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root, OLLAMA_HOST: "127.0.0.1:9" } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await pc.waitForTimeout(1500);
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  await pc.evaluate(async (port) => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, enableTools: true, routerEnabled: true, routerBaseUrl: `http://127.0.0.1:${port}/v1`, routerModel: "Abud-Combo" } }); }, port);
  const opened = app.waitForEvent("window");
  await pc.locator("button", { hasText: /^MINI$/ }).click();
  const mini = await opened;
  await mini.waitForSelector(".mini-shell");
  assert.match(mini.url(), /mini\.html$/);
  const props = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === "ABUD Mini").map((w) => ({ top: w.isAlwaysOnTop(), b: w.getBounds(), visible: w.isVisible() })));
  assert.equal(props.length, 1); assert.equal(props[0].top, true); assert.equal(props[0].visible, true);
  assert.deepEqual([props[0].b.width, props[0].b.height], [380, 232]);
  assert.ok(props[0].b.x >= 0 && props[0].b.y >= 0, "on screen: " + JSON.stringify(props[0].b));
  // Plain question through the normal chat path.
  await mini.locator("input[aria-label='Tanya ABUD']").fill("halo bud");
  await mini.locator("button", { hasText: "Kirim" }).click();
  await mini.locator(".mini-answer").filter({ hasText: "Halo dari mode mini" }).waitFor({ timeout: 20000 });
  if (process.env.MINI_SHOT) await mini.screenshot({ path: process.env.MINI_SHOT.replace(/\.png$/, "-answer.png") });
  // The short method list: no settings, keys or history from the mini window.
  const refused = await mini.evaluate(() => window.abud.call("snapshot").then(() => "allowed", (e) => String(e.message)));
  assert.match(refused, /tidak diizinkan di mode mini/);
  // Guardian approval answered inside the mini window (the system dialog stays open until then).
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, guardianLevel: 0 } }); });
  await app.evaluate(({ dialog }) => { globalThis.__dlg = { shown: 0, closed: 0 }; dialog.showMessageBox = (w, o) => { const x = o ?? w; if (x.title !== "ABUD Guardian") return Promise.resolve({ response: 1, checkboxChecked: false }); globalThis.__dlg.shown++; return new Promise((res) => x.signal?.addEventListener("abort", () => { globalThis.__dlg.closed++; res({ response: 0, checkboxChecked: false }); })); }; });
  // The main window is hidden (closed to tray) while mini mode works: its own "stop" must not cancel the mini turn.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() !== "ABUD Mini")?.hide());
  await mini.locator("input[aria-label='Tanya ABUD']").fill("tolong simpenin di notes: beli kopi");
  await mini.locator("button", { hasText: "Kirim" }).click();
  const card = mini.locator(".approval-bar li");
  await card.waitFor({ timeout: 20000 });
  assert.match(await card.textContent(), /create_note/);
  await pc.evaluate(() => window.abud.call("stop"));
  if (process.env.MINI_SHOT) await mini.screenshot({ path: process.env.MINI_SHOT });
  await card.locator("button", { hasText: "Izinkan sekali" }).click();
  await mini.locator(".mini-answer").filter({ hasText: "Catatan mini tersimpan" }).waitFor({ timeout: 20000 });
  assert.deepEqual(await app.evaluate(() => globalThis.__dlg), { shown: 1, closed: 1 });
  // The conversation is a normal chat, visible in the main window's history.
  const convs = (await pc.evaluate(() => window.abud.call("snapshot"))).conversations;
  assert.ok(convs.some((c) => JSON.stringify(c.messages).includes("beli kopi")), "mini chat saved in history");
  // Open full window (still hidden from the step above), then close the mini window.
  await mini.locator("button[aria-label='Buka jendela penuh']").click();
  await pc.waitForFunction(() => document.visibilityState === "visible", null, { timeout: 8000 }).catch(() => undefined);
  assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.getTitle() !== "ABUD Mini")?.isVisible()), true);
  const closed = mini.waitForEvent("close");
  // The window closes during the click, so Playwright may report the page as gone: the close event is the check.
  await mini.locator("button[aria-label='Tutup mode mini']").click().catch(() => undefined);
  await closed;
  assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === "ABUD Mini").length), 0);
  // The chat command opens it again.
  const again = app.waitForEvent("window");
  await pc.evaluate(async () => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text: "mode mini" }); });
  await (await again).waitForSelector(".mini-shell");
  console.log("PASS: mini mode in Electron: MINI opens a 380x232 always-on-top window, it answers through the chat path, refuses methods outside its list, a Guardian approval is answered inside it while the main window is hidden and sends its own stop (system dialog closed, turn not cancelled), the chat lands in history, open-full and close work, and 'mode mini' reopens it. Mock model; Linux/X11 only (no real tray, Windows or macOS).");
} finally {
  await app?.close().catch(() => undefined);
  server.close();
}
