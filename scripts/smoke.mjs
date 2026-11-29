import { _electron as electron } from "playwright";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const userData = mkdtempSync(join(tmpdir(), "abud-smoke-"));
const launch = () =>
  electron.launch({
    args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"],
    env: { ...process.env, ABUD_TEST_DATA: userData },
    timeout: 30000,
  });
let app;
try {
  app = await launch();
  const page = await app.firstWindow();
  await page.waitForSelector("h1");
  await page.waitForFunction(() => !!window.abud);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const s = await page.evaluate(() => window.abud.call("snapshot"));
  assert.equal(s.hasGroqKey, false);
  assert.equal(s.hasFishKey, false);
  assert.equal(await page.evaluate(() => typeof window.require), "undefined");
  assert.equal(await page.evaluate(() => typeof window.process), "undefined");
  const bad = await page.evaluate(async () => {
    try {
      await window.abud.call("action", {
        name: "open_app",
        args: { app: "cmd" },
      });
      return false;
    } catch {
      return true;
    }
  });
  assert.equal(bad, true);
  await page.getByLabel("Perintah untuk ABUD").fill("Halo ABUD");
  await page.getByLabel("Kirim pesan", { exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Isi Groq API key" }).first()
    .waitFor();
  await page.getByRole("button", { name: "Catatan", exact: true }).click();
  await page.getByLabel("Judul", { exact: true }).fill("Smoke note");
  await page.getByLabel("Isi catatan").fill("Persist across restart");
  await page.getByRole("button", { name: "Simpan catatan" }).click();
  await page.getByRole("heading", { name: "Smoke note" }).waitFor();
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  const tab = (name) => page.getByRole("navigation", { name: "Kategori pengaturan" }).getByRole("button", { name, exact: true }).click();
  await tab("Tools & Izin");
  await page.getByLabel("Kurangi animasi").check();
  await tab("Suara & Audio");
  await page.getByLabel("Hotkey global").fill("");
  // P0 voice status: the active engine is named; with Fish off it is the device voice, no cost.
  await page.getByRole("status", { name: "Status suara" }).filter({ hasText: "Suara aktif" }).waitFor();
  await page
    .getByRole("button", { name: "Simpan pengaturan", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Pengaturan disimpan" })
    .waitFor();
  // P0 safe update: a manual backup appears in the list; the update check reads GitHub Releases (mocked: none yet).
  await app.evaluate(() => {
    const real = globalThis.fetch;
    globalThis.fetch = async (url, init) => String(url).startsWith("https://api.github.com/repos/timeless280602-star/abud-os/releases") ? Response.json([]) : real(url, init);
  });
  await tab("Data Lokal");
  await page.getByRole("button", { name: "Buat cadangan sekarang" }).click();
  await page.getByRole("status").filter({ hasText: "Cadangan dibuat" }).first().waitFor();
  await page.getByRole("cell", { name: "manual" }).first().waitFor();
  await page.getByRole("button", { name: "Cek update" }).click();
  await page.getByRole("status").filter({ hasText: "Belum ada rilis ABUD" }).waitFor();
  const backups = await page.evaluate(() => window.abud.call("backupList"));
  assert.equal(backups.backups.length, 1);
  assert.ok(backups.backups[0].files >= 1);
  const m = await page.evaluate(() => window.abud.call("metrics"));
  assert.ok(m.totalGB > 0);
  assert.ok(m.cpu >= 0 && m.cpu <= 100);
  await page
    .getByRole("button", { name: "Command center", exact: true })
    .click();
  await page.getByLabel("Tutup pesan").click();
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(500);
  mkdirSync("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/desktop-1366.png", fullPage: true });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    false,
  );
  assert.ok(
    (await page.getByLabel("Perintah untuk ABUD").boundingBox()).y < 720,
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: "artifacts/desktop-1920.png", fullPage: true });
  assert.equal(errors.length, 0, errors.join("\n"));
  await app.close();
  app = await launch();
  const next = await app.firstWindow();
  await next.waitForFunction(() => !!window.abud);
  const restored = await next.evaluate(() => window.abud.call("snapshot"));
  assert.equal(restored.preferences.reducedMotion, true);
  assert.equal(restored.notes[0].body, "Persist across restart");
  // Test-only vault and provider mocks; no live key/network is used.
  await app.evaluate(({ safeStorage, dialog }) => {
    // Test-only: accept the one-time "Groq Chat · Free tier" consent dialog.
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "test-vault";
    safeStorage.encryptString = (s) => Buffer.from("TEST-ONLY:" + s);
    safeStorage.decryptString = (b) => b.toString().slice(10);
    globalThis.__scenario = "success";
    globalThis.fetch = async (_url, init) => {
      if (globalThis.__scenario === "401")
        return new Response("private body", { status: 401 });
      if (globalThis.__scenario === "offline") throw Error("network down");
      const body = JSON.parse(init.body);
      if (globalThis.__scenario === "slow")
        return new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(
                new TextEncoder().encode(
                  'data: {"choices":[{"delta":{"content":"Parsial"}}]}\n\n',
                ),
              );
              init.signal.addEventListener(
                "abort",
                () => c.error(new DOMException("Stopped", "AbortError")),
                { once: true },
              );
            },
          }),
        );
      // Cloud chat carries no tools (local tools run on the PC), so the mock answers in plain text.
      const delta = body.tools?.length ? { content: "" } : { content: "Waktu diterima dari tool." };
      return new Response(
        "data: " +
          JSON.stringify({ choices: [{ delta }] }) +
          "\n\ndata: [DONE]\n\n",
      );
    };
  });
  await next.evaluate(async () => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      // Cloud chat is opt-in now (Groq Free Chat); route this fixture to the mocked Groq only.
      preferences: { ...s.preferences, autoRead: false, groqFreeChat: true, groqSemanticIntent: false, routerEnabled: false, localFallback: false },
      groqKey: "non-secret-fixture",
    });
  });
  const id = await next.evaluate(() => window.abud.call("newChat"));
  const answer = await next.evaluate(
    (chatId) => window.abud.call("chat", { chatId, text: "Jam berapa?" }),
    id,
  );
  assert.equal(answer, "Waktu diterima dari tool.");
  // A local tool through the same IPC is logged as a successful activity.
  await next.evaluate(() => window.abud.call("action", { name: "current_time", args: {} }));
  assert.ok(
    (await next.evaluate(() => window.abud.call("snapshot"))).activity.some(
      (a) => a.label === "current_time" && a.status === "success",
    ),
  );
  await app.evaluate(() => {
    globalThis.__scenario = "slow";
  });
  const cancelled = next.evaluate(async (chatId) => {
    try {
      await window.abud.call("chat", { chatId, text: "Uji stop" });
      return false;
    } catch {
      return true;
    }
  }, id);
  await next.waitForTimeout(100);
  await next.evaluate(() => window.abud.call("stop"));
  assert.equal(await cancelled, true);
  const after = await next.evaluate(() => window.abud.call("snapshot"));
  const msgs = after.conversations.find((c) => c.id === id).messages;
  const stopAt = msgs.findIndex((m) => m.role === "user" && m.content === "Uji stop");
  // A stopped cloud turn is either kept as interrupted or not stored; it is never saved as a finished answer.
  assert.ok(stopAt < 0 || msgs[stopAt + 1]?.interrupted === true, JSON.stringify(msgs.slice(-2)));
  // Each cloud failure starts a Groq cooldown, so later turns report the cooldown instead of calling again.
  for (const scenario of ["401", "offline"]) {
    await app.evaluate((_, scenario) => {
      globalThis.__scenario = scenario;
    }, scenario);
    const err = await next.evaluate(async (chatId) => {
      // A cloud failure is either thrown or answered as a plain explanation; both must name the cause.
      try {
        return String(await window.abud.call("chat", { chatId, text: "Uji error" }));
      } catch (e) {
        return e.message;
      }
    }, id);
    assert.match(err, scenario === "401" ? /API key|ditolak|401/i : /cooldown|koneksi|tidak tersedia/i);
    assert.ok(!err.includes("private body"));
  }
  console.log(
    "PASS: mocked provider through real IPC: cloud answer, local tool activity, cancellation (a stopped turn is never saved as finished), 401 without leaking the body, cooldown after a failure.",
  );
  console.log(
    "PASS: sandbox boundary, missing key, rejected action, notes, preferences, voice status, manual backup, update check (mocked GitHub), restart, measured metrics, 1366/1920 layout; no renderer errors.",
  );
} finally {
  await app?.close();
  try { rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.error("cleanup:", e.message); }
}
