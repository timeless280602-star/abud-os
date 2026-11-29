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
  if (process.env.ABUD_DEBUG) { app.process().stderr.on("data", (d) => process.stdout.write("[main] " + d)); app.process().stdout.on("data", (d) => process.stdout.write("[main] " + d)); }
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
  // The options live in the collapsed "Menu" since the chat-first phone layout.
  await mobile.locator("#more > summary").click();
  await mobile.locator("#read").uncheck();
  await mobile.locator("#text").fill("Halo lewat perangkat tepercaya");
  await mobile.locator("#form button.send").click();
  await mobile.locator("#messages").getByText("Terhubung ke ABUD di PC.", { exact: true }).waitFor({ timeout: 8000 }).catch(async (e) => { console.log("STATUS:", await mobile.locator("#status").textContent(), "MSG:", await mobile.locator("#messages").textContent()); throw e; });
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
  // Sync: the owner grants memory + tasks; the phone pulls tasks/reminders/chats and writes back.
  const devId = listed.devices[0].id;
  await pc.evaluate((id) => window.abud.call("connectDevice", { id, op: "permissions", permissions: ["chat", "voice", "home:read", "home:low", "memory", "computer:tasks"] }), devId);
  const taskTitle = "Ringkas laporan sinkron";
  await pc.evaluate((title) => window.abud.call("taskAdd", { title, kind: "reminder", due: Date.now() + 3_600_000, repeatMinutes: 0 }), taskTitle);
  await pc.evaluate(() => window.abud.call("reminderAdd", { title: "Minum obat (PC)", due: Date.now() + 7_200_000 }));
  await mobile.locator("#more > summary").click();
  await mobile.locator("#sync summary").click();
  await mobile.locator("#syncNow").click();
  await mobile.locator("#syncTasks li", { hasText: taskTitle }).waitFor({ timeout: 8000 });
  await mobile.locator("#syncReminders li", { hasText: "Minum obat (PC)" }).waitFor();
  await mobile.locator("#syncChats summary", { hasText: /.+/ }).first().waitFor();
  assert.match(await mobile.locator("#syncChats").textContent(), /Halo lewat perangkat tepercaya/);
  await mobile.locator("#syncTasks li", { hasText: taskTitle }).getByRole("button", { name: "Jeda" }).click();
  await mobile.locator("#syncTasks li", { hasText: taskTitle + " · dijeda" }).waitFor({ timeout: 8000 });
  const pcTask = await pc.evaluate((title) => window.abud.call("taskList").then((v) => v.tasks.find((t) => t.title === title)), taskTitle);
  assert.equal(pcTask.status, "paused");
  // Offline: the PC bridge is down, the reminder is queued on the phone and sent once the PC is back.
  await pc.evaluate(() => window.abud.call("phoneStop"));
  await mobile.locator("#reminderTitle").fill("Telepon ibu (dari HP)");
  await mobile.locator("#reminderDue").fill("2099-01-01T09:00");
  await mobile.locator("#reminderForm button").click();
  await mobile.locator("#syncReminders li", { hasText: "Telepon ibu (dari HP) · menunggu terkirim" }).waitFor({ timeout: 8000 });
  assert.match(await mobile.locator("#syncStatus").textContent(), /Belum terkirim/);
  const before = await pc.evaluate(() => window.abud.call("reminderList"));
  assert.equal(before.some((r) => r.title === "Telepon ibu (dari HP)"), false);
  await pc.evaluate(() => window.abud.call("phoneStart"));
  await mobile.locator("#syncNow").click();
  await mobile.locator("#syncReminders li", { hasText: /^Telepon ibu \(dari HP\) · \d/ }).waitFor({ timeout: 8000 });
  const after = await pc.evaluate(() => window.abud.call("reminderList"));
  assert.equal(after.filter((r) => r.title === "Telepon ibu (dari HP)").length, 1, "queued write must arrive exactly once");
  const cached = await mobile.evaluate(() => new Promise((res) => { const r = indexedDB.open("abud-sync", 1); r.onsuccess = () => { const g = r.result.transaction("queue").objectStore("queue").count(); g.onsuccess = () => res(g.result); }; }));
  assert.equal(cached, 0);
  // F19 handoff: phone → PC shows a banner and an inbox entry; PC → phone opens the chat on the next sync.
  const firstChat = mobile.locator("#syncChats details").first();
  await firstChat.locator("summary").click();
  await firstChat.getByRole("button", { name: "Lanjutkan di PC" }).click();
  await mobile.locator("#syncStatus", { hasText: "Dikirim ke PC" }).waitFor({ timeout: 8000 });
  await pc.locator(".handoff-banner").waitFor({ timeout: 8000 });
  const handoffInbox = await pc.evaluate(() => window.abud.call("inboxList", { source: "connect" }));
  assert.ok(handoffInbox.items.some((i) => /^Lanjutkan di PC/.test(i.title)), JSON.stringify(handoffInbox.items.map((i) => i.title)));
  await pc.locator(".handoff-banner").getByRole("button", { name: "Buka di PC" }).click();
  const pcChat = await pc.evaluate(() => window.abud.call("snapshot").then((s) => s.conversations.find((c) => c.messages.some((m) => m.content.includes("Halo lewat perangkat tepercaya"))).id));
  const sent = await pc.evaluate(({ chatId, deviceId }) => window.abud.call("handoffToPhone", { chatId, deviceId }), { chatId: pcChat, deviceId: devId });
  assert.match(sent, /siap dibuka/);
  await mobile.locator("#syncNow").click();
  await mobile.locator("#messages .message.system", { hasText: "Diteruskan dari PC" }).waitFor({ timeout: 8000 });
  assert.match(await mobile.locator("#messages").textContent(), /Halo lewat perangkat tepercaya/);
  // Remote PC control needs its own permission; then only fixed actions, and Emergency Stop works from the phone.
  await mobile.locator("#pcControl summary").click();
  await mobile.locator("#pcStatus").filter({ hasText: /tidak punya izin/ }).waitFor({ timeout: 8000 });
  await pc.evaluate((id) => window.abud.call("connectDevice", { id, op: "permissions", permissions: ["chat", "voice", "home:read", "home:low", "memory", "computer:tasks", "computer:control"] }), devId);
  await mobile.locator("#pcControl summary").click();
  await mobile.locator("#pcControl summary").click();
  await mobile.locator("#pcActions button[data-action=emergency_stop]").waitFor({ timeout: 8000 });
  assert.match(await mobile.locator("#pcStatus").textContent(), /RAM bebas/);
  const offered = await mobile.locator("#pcActions button").evaluateAll((b) => b.map((x) => x.dataset.action));
  assert.deepEqual(offered, process.platform === "linux" ? ["lock", "emergency_stop"] : offered);
  // Guardian approval from the phone (P2.4): at level 0 a create_note waits; the phone approves, the PC dialog closes.
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, enableTools: true, guardianLevel: 0 } }); });
  await app.evaluate(({ dialog }) => {
    globalThis.__dlg = { shown: 0, closed: 0 };
    globalThis.__prevShow = dialog.showMessageBox;
    dialog.showMessageBox = (w, o) => { const x = o ?? w; if (x.title !== "ABUD Guardian") return Promise.resolve({ response: 1, checkboxChecked: false }); globalThis.__dlg.shown++; return new Promise((res) => x.signal?.addEventListener("abort", () => { globalThis.__dlg.closed++; res({ response: 0, checkboxChecked: false }); })); };
    const sse = (delta, finish) => new Response(`data: ${JSON.stringify({ choices: [{ delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`);
    globalThis.__prevFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const b = (() => { try { return JSON.parse(init?.body ?? "{}"); } catch { return {}; } })();
      const tools = (b.tools ?? []).map((t) => t.function?.name);
      if (b.messages?.at(-1)?.role === "tool") return sse({ content: "Catatan roti tersimpan." }, "stop");
      if (tools.includes("create_note")) return sse({ tool_calls: [{ index: 0, id: "call_note", type: "function", function: { name: "create_note", arguments: JSON.stringify({ title: "Belanja", body: "beli roti" }) } }] }, "tool_calls");
      return globalThis.__prevFetch(url, init);
    };
  });
  const turn = pc.evaluate(async () => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text: "eh bud, simpenin di notes ya: beli roti" }); });
  await mobile.locator("#approvalList li").waitFor({ timeout: 20000 });
  assert.match(await mobile.locator("#approvalList").textContent(), /create_note · level 1/);
  await mobile.locator("#approvalList button", { hasText: "Izinkan sekali" }).click();
  assert.match(String(await turn), /Catatan roti tersimpan/);
  await mobile.locator("#approvalStatus").filter({ hasText: /Disetujui|Tidak ada/ }).waitFor({ timeout: 8000 });
  const dlg = await app.evaluate(() => globalThis.__dlg);
  assert.deepEqual(dlg, { shown: 1, closed: 1 }, "PC dialog shown once and closed by the phone answer");
  const boxed = String(await pc.evaluate(async () => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text: "black box" }); }));
  assert.match(boxed, /create_note \(level 1\) · success · disetujui · .*dijawab dari/, boxed);
  await app.evaluate(({ dialog }) => { globalThis.fetch = globalThis.__prevFetch; dialog.showMessageBox = globalThis.__prevShow; });
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, guardianLevel: 3 } }); });
  if (process.env.ABUD_PHONE_SHOT) await mobile.screenshot({ path: process.env.ABUD_PHONE_SHOT, fullPage: true });
  const stopButton = mobile.locator("#pcActions button[data-action=emergency_stop]");
  await stopButton.click();
  assert.match(await stopButton.textContent(), /Ketuk lagi/);
  assert.equal((await pc.evaluate(() => window.abud.call("emergencyStatus"))).locked, false, "one tap must not stop ABUD");
  await stopButton.click();
  await mobile.locator("#pcStatus").filter({ hasText: /Emergency Stop diaktifkan/ }).waitFor({ timeout: 8000 });
  // Poll from Node: waitForFunction would treat the returned promise itself as truthy.
  const until = async (fn, what) => { for (let i = 0; i < 150; i++) { if (await pc.evaluate(fn)) return; await new Promise((r) => setTimeout(r, 100)); } throw Error("timeout: " + what); };
  await until(() => window.abud.call("emergencyStatus").then((s) => s.locked), "ABUD locked");
  await until(() => window.abud.call("phoneStatus").then((s) => !s.enabled), "bridge stopped");
  // Resume is refused while the stop is still finishing; retry like the owner would.
  let lockedState;
  for (let i = 0; i < 50; i++) { lockedState = await pc.evaluate(() => window.abud.call("emergencyResume").catch(() => null)); if (lockedState && !lockedState.locked) break; await new Promise((r) => setTimeout(r, 200)); }
  assert.equal(lockedState.locked, false);
  assert.equal((await pc.evaluate(() => window.abud.call("phoneStart"))).enabled, true);
  // Revocation on the PC takes effect on the next request.
  await pc.evaluate((id) => window.abud.call("connectDevice", { id, op: "revoke" }), listed.devices[0].id);
  await mobile.locator("#text").fill("Masih bisa?");
  await mobile.locator("#form button.send").click();
  await mobile.locator("#status").filter({ hasText: /dicabut/ }).waitFor({ timeout: 10000 }).catch(async (e) => { console.log("STATUS:", await mobile.locator("#status").textContent(), "MSG:", await mobile.locator("#messages").textContent()); throw e; });
  await pc.evaluate(() => window.abud.call("phoneStop"));
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log("PASS: handoff PC <-> phone (banner + inbox on PC, chat opened on phone after sync).");
  console.log("PASS: ABUD Connect in Electron/Chromium: QR link pairing with WebCrypto P-256 + owner approval, secret cleared from URL, signed chat, reconnect after reload with non-extractable key from IndexedDB, default permissions refuse files, sync of tasks/reminders/chats with task pause from the phone, offline-queued reminder delivered exactly once after the PC bridge restarts, remote PC control gated by its own permission, a Guardian approval answered from the phone (PC dialog closed, Black Box notes who answered), with two-tap Emergency Stop from the phone (resume only on PC), PC revocation. Dialog approval stubbed; not a physical phone.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
