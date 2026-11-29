import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-skills-ui-"));
let app;
try {
  app = await electron.launch({
    args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"],
    env: { ...process.env, ABUD_TEST_DATA: root },
  });
  const page = await app.firstWindow();
  await page.waitForFunction(() => !!window.abud);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.evaluate(async (runtime) => {
    await window.abud.call("stop");
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: { ...s.preferences, handsFreeOnStart: false, skillRuntime: runtime, autoRead: false },
    });
  }, resolve("."));
  await page.reload();
  await page.waitForFunction(() => !!window.abud);
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await page.getByRole("navigation", { name: "Kategori pengaturan" }).getByRole("button", { name: "Skills & Runtime", exact: true }).click();
  for (const name of ["Skill Library · Preview", "Galeri skill", "Office Skill Center"])
    await page.getByRole("heading", { name }).waitFor();
  // Office Skill Center health check runs the real local probe: package rows when the skill Python exists,
  // otherwise the plain "not found" message (this CI image has no skill runtime).
  await page.getByRole("button", { name: "Periksa paket lokal", exact: true }).click();
  await page.getByText(/^markitdown: /).or(page.getByText(/Program skill tidak ditemukan/).first()).first().waitFor({ timeout: 60000 });
  // Real memory MCP server from this checkout's node_modules, probed through IPC.
  const probe = await page.evaluate(() => window.abud.call("skillProbe", "memory"));
  assert.ok(probe.tools.length > 0, JSON.stringify(probe));
  const output = join(root, "skill-runtime", "models");
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "hey_jarvis_v0.1.onnx"), "fixture");
  await page.evaluate(async () => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: { ...s.preferences, skillRuntime: "", greetOnStart: false },
    });
    globalThis.__wake = [];
    window.abud.subscribe((e) => {
      if (e.type === "wake") globalThis.__wake.push(e.status);
    });
  });
  await app.evaluate(() => {
    const cp = process.getBuiltinModule("child_process");
    const original = cp.spawn;
    cp.spawn = (exe, args, opts) =>
      args?.some((a) => a.endsWith("wake.py"))
        ? original(
            process.execPath,
            [
              "-e",
              `console.log(JSON.stringify({status:'ready'}));setTimeout(()=>{console.log(JSON.stringify({status:'wake'}));},350);`,
            ],
            { ...opts, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } },
          )
        : original(exe, args, opts);
  });
  await page.evaluate(() => window.abud.call("wakeStart"));
  await page.waitForFunction(() => globalThis.__wake.includes("detected"));
  assert.ok((await page.evaluate(() => globalThis.__wake)).includes("ready"));
  assert.equal(
    (await page.evaluate(() => window.abud.call("skillStatus"))).wakeActive,
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: actual Electron Skills & Runtime UI, Office package health check (rows or clear error), real memory MCP probe, synthetic wake process event and cleanup. No real model/audio/GPU tested.",
  );
} finally {
  await app?.close();
  try { rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.error("cleanup:", e.message); }
}
