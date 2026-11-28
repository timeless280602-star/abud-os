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
  await app.evaluate(() => {
    globalThis.__janCalls = [];
    globalThis.fetch = async (url, init) => {
      globalThis.__janCalls.push(String(url));
      if (String(url).endsWith("/models"))
        return Response.json({ data: [{ id: "local-fixture" }] });
      if (!String(url).startsWith("http://127.0.0.1:1337/"))
        throw Error("Unexpected cloud route");
      return new Response(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content: "Halo dari Jan lokal." } }],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    };
  });
  await page.evaluate(async (runtime) => {
    await window.abud.call("stop");
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: {
        ...s.preferences,
        chatProvider: "jan",
        janModel: "local-fixture",
        handsFreeOnStart: false,
        skillRuntime: runtime,
        autoRead: false,
      },
    });
  }, resolve("."));
  await page.reload();
  await page.waitForFunction(()=>!!window.abud);
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await page.getByRole("heading", { name: "SKILL & MODEL LOKAL" }).waitFor();
  await page
    .getByRole("button", { name: "Simpan & tes Jan", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Jan tersambung. Model: local-fixture" })
    .waitFor();
  await page
    .getByRole("button", { name: "Tes koneksi memory", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "memory: tersambung" })
    .waitFor();
  const answer = await page.evaluate(async () => {
    const id = await window.abud.call("newChat");
    return window.abud.call("chat", { chatId: id, text: "Halo" });
  });
  assert.match(answer, /Jan lokal/);
  assert.ok(
    (await app.evaluate(() => globalThis.__janCalls)).every((url) =>
      url.startsWith("http://127.0.0.1:1337/"),
    ),
  );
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
    "PASS: actual Electron settings UI, real memory MCP probe, Jan loopback routing with mocked API, synthetic wake process event and cleanup. No real model/audio/GPU tested.",
  );
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
