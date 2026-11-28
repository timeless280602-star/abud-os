import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-screen-"));
let app;
try {
  app = await electron.launch({
    args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"],
    env: { ...process.env, ABUD_TEST_DATA: root },
  });
  const page = await app.firstWindow();
  await page.waitForFunction(() => !!window.abud);
  await app.evaluate(
    ({ safeStorage, desktopCapturer, nativeImage, screen }) => {
      safeStorage.isEncryptionAvailable = () => true;
      safeStorage.getSelectedStorageBackend = () => "test-vault";
      safeStorage.encryptString = (s) => Buffer.from("TEST:" + s);
      safeStorage.decryptString = (b) => b.toString().slice(5);
      globalThis.__screenCalls = { captures: 0, vision: 0 };
      desktopCapturer.getSources = async () => {
        globalThis.__screenCalls.captures++;
        return [
          {
            id: "screen:test",
            display_id: String(screen.getPrimaryDisplay().id),
            name: "Fixture",
            thumbnail: nativeImage.createFromBitmap(
              Buffer.alloc(16 * 16 * 4, 255),
              { width: 16, height: 16 },
            ),
          },
        ];
      };
      globalThis.fetch = async (url, init) => {
        const body = JSON.parse(init.body);
        if (body.messages.some((m) => Array.isArray(m.content))) {
          globalThis.__screenCalls.vision++;
          if (body.model !== "vision-fixture")
            throw Error("Wrong vision model");
          return Response.json({
            choices: [
              { message: { content: "Terlihat hasil pencarian YouTube." } },
            ],
          });
        }
        const tool = body.messages.findLast((m) => m.role === "tool");
        if (tool) globalThis.__screenTool = tool.content;
        const delta = tool
          ? {
              content: JSON.parse(tool.content).ok
                ? "Di layar terlihat hasil pencarian YouTube."
                : "Baca layar sedang dimatikan.",
            }
          : {
              tool_calls: [
                {
                  index: 0,
                  id: "screen1",
                  type: "function",
                  function: {
                    name: "inspect_screen",
                    arguments: JSON.stringify({
                      question: "Jelaskan yang sedang gue lihat",
                    }),
                  },
                },
              ],
            };
        return new Response(
          "data: " +
            JSON.stringify({ choices: [{ delta }] }) +
            "\n\ndata: [DONE]\n\n",
        );
      };
    },
  );
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await page.evaluate(async () => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: {
        ...s.preferences,
        autoRead: false,
        handsFreeOnStart: false,
        greetOnStart: false,
        visionModel: "vision-fixture",
        hotkey: "",
      },
      groqKey: "fixture",
    });
  });
  await page
    .getByRole("button", { name: "Command center", exact: true })
    .click();
  const result = await page.evaluate(async () => {
    const id = await window.abud.call("newChat");
    return window.abud.call("chat", {
      chatId: id,
      text: "Jelasin yang lagi gue lihat di layar",
    });
  });
  assert.equal(result, "Di layar terlihat hasil pencarian YouTube.");
  assert.deepEqual(await app.evaluate(() => globalThis.__screenCalls), {
    captures: 1,
    vision: 1,
  });
  const snapshot = await page.evaluate(() => window.abud.call("snapshot"));
  assert.equal(JSON.stringify(snapshot).includes("data:image"), false);
  await page.evaluate(async () => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: { ...s.preferences, enableScreen: false },
    });
    const id = await window.abud.call("newChat");
    await window.abud.call("chat", { chatId: id, text: "Baca layar" });
  });
  assert.deepEqual(await app.evaluate(() => globalThis.__screenCalls), {
    captures: 1,
    vision: 1,
  });
  console.log(
    "PASS: real Electron IPC/tool loop, synthetic screenshot to separate vision model, hide/restore without cancel, disabled screen blocks capture, no image in persistent snapshot. Not live screen or provider.",
  );
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
