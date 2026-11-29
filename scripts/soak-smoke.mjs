// Long-run stability (roadmap P4 "uji ketahanan jangka panjang"), in Electron on X11 with a MOCK
// OpenAI-compatible server (not a real model). Repeats the everyday mix many times: small talk, a tool
// turn that waits for Guardian approval (approved in the window, refused, or answered from the mini
// window), mini mode open/ask/close, and Emergency Stop + resume. Measures main and renderer memory,
// event listeners and windows, and fails on leaks, stuck approvals, lost answers or slow turns.
// SOAK_ROUNDS (default 60) sets the length; the report goes to SOAK_REPORT if set.
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const ROUNDS = Math.max(20, Number(process.env.SOAK_ROUNDS) || 60);
const root = mkdtempSync(join(tmpdir(), "abud-soak-"));
const sse = (delta, finish = "stop") => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`;
let modelCalls = 0;
const server = createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    modelCalls++;
    const b = JSON.parse(body || "{}"); const tools = (b.tools ?? []).map((t) => t.function.name); const last = b.messages.at(-1);
    const user = JSON.stringify(b.messages.filter((m) => m.role === "user").at(-1) ?? "");
    res.writeHead(200, { "content-type": "text/event-stream" });
    if (last.role === "tool") return res.end(sse({ content: /ditolak/.test(last.content) ? "Oke, tidak jadi dicatat." : "Sudah dicatat." }));
    if (tools.includes("create_note")) return res.end(sse({ tool_calls: [{ index: 0, id: "call_" + modelCalls, type: "function", function: { name: "create_note", arguments: JSON.stringify({ title: "Soak", body: "catatan " + modelCalls }) } }] }, "tool_calls"));
    if (/simpenin/.test(user)) return res.end(sse({ content: JSON.stringify({ action: "run" }) }));
    return res.end(sse({ content: "Halo, putaran " + modelCalls + "." }));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const mb = (n) => Math.round((n / 2 ** 20) * 10) / 10;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--disable-gpu", "--js-flags=--expose-gc", "--enable-precise-memory-info"], env: { ...process.env, ABUD_TEST_DATA: root, OLLAMA_HOST: "127.0.0.1:9" } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await pc.waitForTimeout(1500);
  // Guardian dialogs wait until the answer comes from the window (they close through their abort signal);
  // other dialogs (Emergency resume) answer "yes".
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = (w, o) => { const x = o ?? w; if (x.title !== "ABUD Guardian") return Promise.resolve({ response: 1, checkboxChecked: false }); return new Promise((res) => x.signal?.addEventListener("abort", () => res({ response: 0, checkboxChecked: false }))); }; });
  await pc.evaluate(async (port) => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, enableTools: true, guardianLevel: 0, routerEnabled: true, routerBaseUrl: `http://127.0.0.1:${port}/v1`, routerModel: "Abud-Combo" } }); }, port);
  const ask = (text) => pc.evaluate(async (text) => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text }); }, text);
  const measure = async () => {
    const main = await app.evaluate(({ BrowserWindow, ipcMain }) => { globalThis.gc?.(); const m = process.memoryUsage(); const w = BrowserWindow.getAllWindows(); return { heap: m.heapUsed, rss: m.rss, windows: w.length, handles: process._getActiveHandles?.().length ?? 0, winListeners: w.reduce((a, x) => a + x.eventNames().reduce((b, n) => b + x.listenerCount(n), 0), 0) }; });
    const r = await pc.evaluate(() => { window.gc?.(); return { renderer: performance.memory?.usedJSHeapSize ?? 0, dom: document.getElementsByTagName("*").length }; });
    return { ...main, ...r };
  };
  const samples = [], turns = [], failures = [];
  const timed = async (label, fn) => { const t = Date.now(); try { const r = await fn(); turns.push({ label, ms: Date.now() - t }); return r; } catch (e) { failures.push(label + ": " + String(e?.message ?? e).slice(0, 160)); return undefined; } };
  for (let round = 1; round <= ROUNDS; round++) {
    if (process.env.SOAK_VERBOSE) console.log("round", round, turns.length, failures.length);
    await timed("chat", async () => assert.match(String(await ask("halo bud, apa kabar?")), /Halo, putaran/));
    if (round % 5 === 0) {
      const mode = (round / 5) % 3; // 0 approve in window, 1 refuse in window, 2 answer from mini mode
      await timed("approval-" + ["window", "refuse", "mini"][mode], async () => {
        let mini;
        if (mode === 2) { const opened = app.waitForEvent("window"); await pc.evaluate(() => window.abud.call("miniToggle")); mini = await opened; await mini.waitForSelector(".mini-shell"); }
        const turn = ask("tolong simpenin di notes ya: soak " + round);
        const where = mini ?? pc;
        const card = where.locator(".approval-bar li");
        await card.waitFor({ timeout: 15000 });
        await card.locator("button", { hasText: mode === 1 ? "Tolak" : "Izinkan sekali" }).click();
        const answer = String(await turn);
        assert.match(answer, mode === 1 ? /tidak jadi/ : /Sudah dicatat/, answer);
        await where.locator(".approval-bar").waitFor({ state: "detached", timeout: 8000 });
        if (mini) { const closed = mini.waitForEvent("close"); await mini.locator("button[aria-label='Tutup mode mini']").click().catch(() => undefined); await closed; }
      });
    }
    if (round % 10 === 0) {
      await timed("mini-ask", async () => {
        const opened = app.waitForEvent("window"); await pc.evaluate(() => window.abud.call("miniToggle")); const mini = await opened;
        await mini.waitForSelector(".mini-shell");
        await mini.locator("input[aria-label='Tanya ABUD']").fill("halo dari mini");
        await mini.locator("button", { hasText: "Kirim" }).click();
        await mini.locator(".mini-answer").filter({ hasText: /Halo, putaran/ }).waitFor({ timeout: 15000 });
        const closed = mini.waitForEvent("close"); await mini.locator("button[aria-label='Tutup mode mini']").click().catch(() => undefined); await closed;
      });
    }
    if (round % 15 === 0) {
      await timed("emergency", async () => {
        const v = await pc.evaluate(() => window.abud.call("emergencyStop")); assert.equal(v.locked, true);
        let s; for (let i = 0; i < 50; i++) { s = await pc.evaluate(() => window.abud.call("emergencyResume").catch(() => null)); if (s && !s.locked) break; await new Promise((r) => setTimeout(r, 200)); }
        assert.equal(s?.locked, false, "resumed");
      });
    }
    if (round % 5 === 0 || round === 1) samples.push({ round, ...(await measure()) });
  }
  const end = await measure();
  const pending = await pc.evaluate(() => window.abud.call("approvals"));
  const log = await pc.evaluate(() => window.abud.call("guardianLog", { limit: 200 }));
  // Leak checks: compare the settled second quarter with the last quarter (first rounds warm caches up).
  const q = Math.max(1, Math.floor(samples.length / 4));
  const early = samples.slice(q, 2 * q), late = samples.slice(-q);
  const growth = { heap: median(late.map((s) => s.heap)) - median(early.map((s) => s.heap)), renderer: median(late.map((s) => s.renderer)) - median(early.map((s) => s.renderer)) };
  const per = (label) => turns.filter((t) => t.label.startsWith(label)).map((t) => t.ms);
  const p95 = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))] : 0);
  const report = {
    rounds: ROUNDS, turns: turns.length, failures, modelCalls,
    memoryMB: { mainHeapStart: mb(samples[0].heap), mainHeapEnd: mb(end.heap), mainRssEnd: mb(end.rss), rendererStart: mb(samples[0].renderer), rendererEnd: mb(end.renderer), mainHeapGrowthLateVsEarly: mb(growth.heap), rendererGrowthLateVsEarly: mb(growth.renderer) },
    leaks: { activeHandles: [samples[1]?.handles ?? samples[0].handles, end.handles], windowListeners: [samples[0].winListeners, end.winListeners], domNodes: [samples[1]?.dom ?? samples[0].dom, end.dom] }, windowsEnd: end.windows,
    p95ms: { chat: p95(per("chat")), approval: p95(per("approval")), mini: p95(per("mini")), emergency: p95(per("emergency")) },
    blackBox: { entries: log.stats.total, chainOk: log.check.ok }, pendingApprovals: pending.items.length,
  };
  console.log(JSON.stringify(report, null, 2));
  if (process.env.SOAK_REPORT) writeFileSync(process.env.SOAK_REPORT, JSON.stringify(report, null, 2) + "\n");
  assert.deepEqual(failures, [], "every turn answered");
  assert.equal(pending.items.length, 0, "no approval left waiting");
  assert.equal(end.windows, 1, "mini windows closed, nothing left behind");
  assert.ok(end.winListeners <= samples[0].winListeners + 2, "no window listener build-up: " + JSON.stringify(report.leaks));
  assert.ok(end.handles <= report.leaks.activeHandles[0] + 5, "no timer/socket build-up: " + JSON.stringify(report.leaks));
  assert.ok(end.dom <= report.leaks.domNodes[0] * 1.5 + 300, "no DOM build-up: " + JSON.stringify(report.leaks));
  assert.equal(log.check.ok, true, "Black Box hash chain intact after the run");
  assert.ok(growth.heap < 40 * 2 ** 20, "main heap growth late vs early < 40 MB: " + mb(growth.heap));
  assert.ok(growth.renderer < 40 * 2 ** 20, "renderer heap growth late vs early < 40 MB: " + mb(growth.renderer));
  assert.ok(report.p95ms.chat < 5000, "chat p95 under 5 s with a local mock: " + report.p95ms.chat);
  console.log(`PASS: soak in Electron: ${ROUNDS} rounds, ${turns.length} turns (chat, Guardian approvals in the window / refused / from mini mode, mini ask, Emergency Stop + resume) with no lost answers, no stuck approvals or windows, no listener/timer/DOM build-up, intact Black Box, heap growth main ${mb(growth.heap)} MB / renderer ${mb(growth.renderer)} MB late vs early. Mock model on Linux/X11; not a real Mac or Windows PC, not hours of real use.`);
} finally {
  await Promise.race([app?.close().catch(() => undefined), new Promise((r) => setTimeout(r, 15000))]);
  server.closeAllConnections?.(); server.close();
}
