import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-connect-ui-"));
let app;
try {
  app = await electron.launch({
    args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"],
    env: { ...process.env, ABUD_TEST_DATA: root },
  });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ safeStorage }) => {
    process.getBuiltinModule("os").networkInterfaces = () => ({
      fixture: [{ family: "IPv4", internal: false, address: "192.168.1.8" }],
    });
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "test-vault";
    safeStorage.encryptString = (s) => Buffer.from("TEST:" + s);
    safeStorage.decryptString = (b) => b.toString().slice(5);
    globalThis.__phoneCalls = { stt: 0, chat: 0 };
    globalThis.fetch = async (url, init) => {
      // Phone chat is local-only by policy, so the fixture stands in for Ollama (tags + OpenAI-compatible chat).
      if (String(url).endsWith("/api/tags")) return Response.json({ models: [{ name: "qwen3:4b", size: 2.5e9, digest: "a".repeat(64), details: { parameter_size: "4B" } }] });
      if (url.endsWith("/transcriptions")) {
        globalThis.__phoneCalls.stt++;
        return Response.json({
          text: "Halo dari iPhone",
          segments: [{ no_speech_prob: 0.01, avg_logprob: -0.1 }],
        });
      }
      globalThis.__phoneCalls.chat++;
      return new Response(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content: "Terhubung ke ABUD di PC." } }],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    };
  });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  await pc.evaluate(async () => {
    await window.abud.call("stop");
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: {
        ...s.preferences,
        handsFreeOnStart: false,
        greetOnStart: false,
        hotkey: "",
        autoRead: false,
        localTts: false,
        localStt: false,
        localFallback: true,
        ollamaModel: "qwen3:4b",
      },
      groqKey: "fixture",
    });
  });
  const status = await pc.evaluate(() => window.abud.call("phoneStart"));
  assert.equal(status.enabled, true);
  const challenge = await pc.evaluate(() => window.abud.call("connectPairStart"));
  assert.match(challenge.url, /#pair=/);
  assert.match(challenge.qr, /^data:image\/png;base64,/);
  const local = challenge.url.replace(/^https:\/\/[^/]+/, "https://127.0.0.1:3210");
  const windowEvent = app.waitForEvent("window");
  await app.evaluate(async ({ BrowserWindow, session }, url) => {
    const s = session.fromPartition("persist:connect-test");
    s.setCertificateVerifyProc((req, cb) => cb(req.hostname === "127.0.0.1" ? 0 : -3));
    globalThis.__phoneWindow = new BrowserWindow({ width: 390, height: 844, show: true, webPreferences: { partition: "persist:connect-test", contextIsolation: true, sandbox: true, nodeIntegration: false } });
    await globalThis.__phoneWindow.loadURL(url);
  }, local);
  const mobile = await windowEvent;
  await mobile.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  mobile.on("pageerror", (e) => errors.push(e.message));
  await mobile.locator("#pairNew").waitFor();
  assert.equal(await mobile.evaluate(() => location.hash), "", "pairing secret must be removed from the address bar");
  const fp = await mobile.locator("#fp").textContent();
  assert.match(fp, /^[0-9a-f]{4}(-[0-9a-f]{4}){3}$/);
  await mobile.locator("#deviceName").fill("HP Uji Connect");
  await mobile.locator("#pairSend").click();
  await mobile.locator("#controls").waitFor({ timeout: 15000 });
  await mobile.locator("#read").uncheck();
  await mobile.locator("#text").fill("Halo lewat perangkat tepercaya");
  await mobile.locator("#form button").click();
  await mobile.getByText("ABUD: Terhubung ke ABUD di PC.", { exact: true }).waitFor({ timeout: 8000 }).catch(async (e) => { console.log("STATUS:", await mobile.locator("#status").textContent(), "MSG:", await mobile.locator("#messages").textContent()); throw e; });
  const listed = await pc.evaluate(() => window.abud.call("connectDevices"));
  assert.equal(listed.devices.length, 1);
  assert.equal(listed.devices[0].name, "HP Uji Connect");
  assert.equal(listed.devices[0].lastMethod, "lan");
  assert.equal("publicKey" in listed.devices[0], false);
  if (process.env.ABUD_SHOT) {
    await pc.getByRole("button", { name: "Pengaturan", exact: true }).click();
    await pc.getByRole("button", { name: /^Mobile/ }).first().click();
    await pc.evaluate(() => window.abud.call("connectPairStart"));
    await pc.locator(".pair-qr img").waitFor();
    await pc.locator(".trusted-devices").screenshot({ path: process.env.ABUD_SHOT });
    await pc.evaluate(() => window.abud.call("connectPairCancel"));
  }
  // A new page load (new session, no code typed) reconnects with the stored non-extractable key.
  await mobile.reload();
  await mobile.locator("#trusted").waitFor();
  const extractable = await mobile.evaluate(() => new Promise((res) => { const r = indexedDB.open("abud-connect", 1); r.onsuccess = () => { const g = r.result.transaction("identity").objectStore("identity").get("device"); g.onsuccess = () => res(g.result.keys.privateKey.extractable); }; }));
  assert.equal(extractable, false);
  await mobile.locator("#trustedConnect").click();
  await mobile.locator("#controls").waitFor();
  // Files are not in the default permissions.
  const fileErr = await mobile.evaluate(async () => { document.getElementById("sharedDownload").click(); await new Promise((r) => setTimeout(r, 800)); return document.getElementById("fileStatus").textContent; });
  assert.match(fileErr, /tidak punya izin/);
  // Revocation on the PC takes effect on the next request.
  await pc.evaluate((id) => window.abud.call("connectDevice", { id, op: "revoke" }), listed.devices[0].id);
  await mobile.locator("#text").fill("Masih bisa?");
  await mobile.locator("#form button").click();
  await mobile.locator("#status").filter({ hasText: /dicabut/ }).waitFor();
  await pc.evaluate(() => window.abud.call("phoneStop"));
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log("PASS: ABUD Connect in Electron/Chromium: QR link pairing with WebCrypto P-256 + owner approval, secret cleared from URL, signed chat, reconnect after reload with non-extractable key from IndexedDB, default permissions refuse files, PC revocation. Dialog approval stubbed; not a physical phone.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
