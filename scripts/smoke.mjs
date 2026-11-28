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
  await page.getByLabel("Kurangi animasi").check();
  await page.getByLabel("Hotkey global").fill("");
  await page
    .getByRole("button", { name: "Simpan pengaturan", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Pengaturan disimpan" })
    .waitFor();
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
  await app.evaluate(({ safeStorage }) => {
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
      const hasResult = body.messages.some((m) => m.role === "tool");
      const delta = hasResult
        ? { content: "Waktu diterima dari tool." }
        : {
            tool_calls: [
              {
                index: 0,
                id: "clock_call",
                function: { name: "current_time", arguments: "{}" },
              },
            ],
          };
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
      preferences: { ...s.preferences, autoRead: false },
      groqKey: "non-secret-fixture",
    });
  });
  const id = await next.evaluate(() => window.abud.call("newChat"));
  const answer = await next.evaluate(
    (chatId) => window.abud.call("chat", { chatId, text: "Jam berapa?" }),
    id,
  );
  assert.equal(answer, "Waktu diterima dari tool.");
  assert.ok(
    (await next.evaluate(() => window.abud.call("snapshot"))).activity.some(
      (a) => a.label === "current_time" && a.status === "success",
    ),
  );
  for (const scenario of ["401", "offline"]) {
    await app.evaluate((_, scenario) => {
      globalThis.__scenario = scenario;
    }, scenario);
    const err = await next.evaluate(async (chatId) => {
      try {
        await window.abud.call("chat", { chatId, text: "Uji error" });
        return "";
      } catch (e) {
        return e.message;
      }
    }, id);
    assert.ok(err.includes(scenario === "401" ? "API key" : "koneksi gagal"));
    assert.ok(!err.includes("private body"));
  }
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
  assert.equal(
    after.conversations.find((c) => c.id === id).messages.at(-1).interrupted,
    true,
  );
  console.log(
    "PASS: mocked provider through real IPC: tool loop, 401, offline, cancellation and partial history.",
  );
  console.log(
    "PASS: sandbox boundary, missing key, rejected action, notes, preferences, restart, measured metrics, 1366/1920 layout; no renderer errors.",
  );
} finally {
  await app?.close();
  rmSync(userData, { recursive: true, force: true });
}
