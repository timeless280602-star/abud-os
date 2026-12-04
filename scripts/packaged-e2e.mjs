// RC35: end-to-end check of a PACKAGED (installed-like) ABUD on CI, Windows and macOS, before a patch is shipped.
// Uses the runner's own fresh profile (packaged builds ignore ABUD_TEST_DATA) and a MOCK 9Router (no real keys).
//  1. the app opens, the bridge answers, the version matches package.json;
//  2. a chat turn goes through the cloud path and comes back;
//  3. Asisten Uji Akhir saves an answer and Laporan Masalah is written without the router key in it;
//  4. offline AI: on macOS the engine is inside the app; with ABUD_E2E_MODEL (a GGUF file) the mock cloud is
//     shut down and the next chat is answered by the offline model through the real llama.cpp engine;
//  5. screenshots of home and settings (incl. the Uji Akhir tab) for the record.
// Usage: node scripts/packaged-e2e.mjs "<path to ABUD executable>" [screenshot folder]
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const exe = process.argv[2];
const shots = process.argv[3] || "e2e-shots";
const model = process.env.ABUD_E2E_MODEL || "";
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
if (!exe) { console.error("usage: packaged-e2e <exe> [shots]"); process.exit(2); }
mkdirSync(shots, { recursive: true });
const FAKE_KEY = "router-e2e-" + "x".repeat(24);

const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "Halo dari mock 9Router." } }] })}\n\ndata: [DONE]\n\n`);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const step = (name) => console.log("PASS", name);
const app = await electron.launch({ executablePath: exe, args: process.platform === "linux" ? ["--no-sandbox", "--disable-gpu"] : [], timeout: 90_000 });
try {
  const pc = await app.firstWindow({ timeout: 90_000 });
  await pc.waitForFunction(() => !!window.abud, null, { timeout: 60_000 });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  await pc.waitForTimeout(2000);
  // A runner that killed ABUD earlier (RAM probe) can leave it locked; resume the way the owner would.
  const lock = await pc.evaluate(() => window.abud.call("emergencyStatus"));
  if (lock?.locked) { console.log("ABUD was locked: " + (lock.reason || "") + "; resuming"); await pc.evaluate(() => window.abud.call("emergencyResume")); }
  const userData = await app.evaluate(({ app }) => app.getPath("userData"));
  const snap = await pc.evaluate(() => window.abud.call("snapshot"));
  const status = await pc.evaluate(() => window.abud.call("diagnostics"));
  assert.equal(status.version, version, "packaged version");
  step(`opened ABUD ${status.version} on ${status.platform}`);
  await pc.screenshot({ path: join(shots, "01-home.png") });

  // First start can still be busy (readiness check, greeting): wait until Settings may change.
  for (let i = 0; ; i++) {
    try { await saveRouter(); break; }
    catch (e) { if (i >= 30 || !/Hentikan proses/.test(String(e))) throw e; await pc.waitForTimeout(2000); }
  }
  async function saveRouter() { await pc.evaluate(async ([port, key]) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, routerEnabled: true, routerBaseUrl: `http://127.0.0.1:${port}/v1`, routerModel: "Abud-Combo" }, ...(key ? { routerKey: key } : {}) });
  }, [port, process.platform === "linux" ? "" : FAKE_KEY]); } // Linux CI has no OS keychain
  const chat = await pc.evaluate(() => window.abud.call("newChat"));
  const a1 = String(await pc.evaluate((id) => window.abud.call("chat", { chatId: id, text: "halo abud, apa kabar?" }), chat));
  assert.match(a1, /mock 9Router/, a1);
  step("chat through the cloud path: " + a1);

  const res = await pc.evaluate(() => window.abud.call("finalTestSet", { id: "e2e1", result: { status: "fail", note: "uji CI", at: new Date().toISOString(), text: "langkah uji", section: "CI" } }));
  assert.equal(res.e2e1.status, "fail");
  const rep = await pc.evaluate(() => window.abud.call("problemReport"));
  const text = readFileSync(rep.path, "utf8");
  assert.match(text, /Laporan Masalah/);
  assert.match(text, /GAGAL \[e2e1\]/);
  assert.ok(!text.includes(FAKE_KEY), "router key must not be in the report");
  step("Asisten Uji Akhir + Laporan Masalah: " + rep.path);

  const off = await pc.evaluate(() => window.abud.call("offlineStatus"));
  if (process.platform === "darwin") assert.equal(off.supported, true, "engine must be inside the macOS app: " + off.reason);
  step(`offline AI status: supported=${off.supported}${off.reason ? " (" + off.reason + ")" : ""}`);

  if (model && off.supported) {
    const dir = join(userData, "offline-ai");
    mkdirSync(dir, { recursive: true });
    copyFileSync(model, join(dir, "qwen2.5-0.5b-instruct-q4_k_m.gguf"));
    writeFileSync(join(dir, "config.json"), JSON.stringify({ enabled: true, model: "qwen2.5-0.5b" }));
    await new Promise((r) => server.close(r));
    const offChat = await pc.evaluate(() => window.abud.call("newChat"));
    const t0 = Date.now();
    const a2 = String(await pc.evaluate((id) => window.abud.call("chat", { chatId: id, text: "Apa ibu kota Indonesia? Jawab singkat." }), offChat));
    assert.ok(a2.trim().length > 0, "offline answer");
    const snap2 = await pc.evaluate(() => window.abud.call("snapshot"));
    const used = (snap2.activity || []).find((x) => x.label === "AI offline");
    assert.ok(used && used.status === "success", "activity shows AI offline: " + JSON.stringify((snap2.activity || []).slice(0, 5)));
    step(`offline answer in ${Date.now() - t0} ms without cloud: ${a2.slice(0, 160)}`);
  }

  await pc.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /pengaturan|settings/i.test(x.textContent || x.getAttribute("aria-label") || "")); b?.click(); });
  await pc.waitForTimeout(800);
  await pc.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => (x.textContent || "").trim() === "Uji Akhir"); b?.click(); });
  await pc.waitForTimeout(800);
  await pc.screenshot({ path: join(shots, "02-uji-akhir.png") });
  const hasPanel = await pc.evaluate(() => document.body.innerText.includes("Asisten Uji Akhir"));
  step("settings screenshot taken" + (hasPanel ? " (Uji Akhir panel visible)" : " (panel not reached by click; IPC checks above passed)"));
  void snap;
  console.log("E2E PASS");
} finally {
  await app.close().catch(() => undefined);
  if (server.listening) server.close();
}
