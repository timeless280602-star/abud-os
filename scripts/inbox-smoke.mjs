// F15 + F18 end-to-end in Electron: a folder monitor created from plain text notices a new PDF on
// its next tick and the event lands in the inbox with a fired reminder. Real timers (about 70 s).
import { _electron as electron } from "playwright";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-inbox-"));
const outside = mkdtempSync(join(tmpdir(), "abud-watch-"));
const watched = join(outside, "Unduhan");
mkdirSync(watched);
writeFileSync(join(watched, "lama.pdf"), "x");
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  if (process.env.ABUD_DEBUG) { app.process().on("exit", (c, sig) => console.log("[main exit]", c, sig)); app.process().stderr.on("data", (d) => process.stdout.write("[main] " + d)); app.process().stdout.on("data", (d) => process.stdout.write("[main] " + d)); }
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  // The reminder alarm's non-Windows fallback (system beep) crashes Electron in this headless Linux
  // sandbox, and so may desktop notifications; both are stubbed. The inbox entry is what is checked.
  await app.evaluate(({ dialog, Notification, shell }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); Notification.isSupported = () => false; shell.beep = () => {}; });
  await pc.evaluate(async (folder) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, skillFolders: [folder] } });
  }, watched);
  // Unapproved folders are refused.
  const refused = await pc.evaluate(() => window.abud.call("monitorFromText", "pantau folder Rahasia, kabari kalau ada file PDF baru").then(() => "", (e) => String(e)));
  assert.match(refused, /belum diizinkan/);
  const added = await pc.evaluate(() => window.abud.call("monitorFromText", "pantau folder Unduhan, kabari kalau ada file PDF baru"));
  assert.equal(added.added.kind, "folder");
  assert.deepEqual(added.added.ext, ["pdf"]);
  if (!process.env.NO_REM) await pc.evaluate(() => window.abud.call("reminderAdd", { title: "Minum air", due: Date.now() + 1500 }));
  // First tick is the baseline; the file appears after it and is reported on the next tick.
  for (let i = 0; i < 33; i++) { await new Promise((r) => setTimeout(r, 1000)); if (process.env.ABUD_DEBUG && i % 5 === 0) console.log("t", i, await pc.evaluate(() => window.abud.call("inboxList")).then((x) => x.items.length, (e) => String(e))); }
  writeFileSync(join(watched, "tagihan.pdf"), "x");
  writeFileSync(join(watched, "foto.png"), "x");
  let inbox;
  for (let i = 0; i < 45; i++) {
    inbox = await pc.evaluate(() => window.abud.call("inboxList"));
    if (inbox.items.some((x) => x.source === "monitor")) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const monitor = inbox.items.find((x) => x.source === "monitor");
  assert.ok(monitor, "monitor event in inbox: " + JSON.stringify(inbox.items.map((x) => x.title)));
  assert.equal(monitor.detail, "tagihan.pdf");
  assert.ok(inbox.items.some((x) => x.source === "reminder" && x.title === "Minum air"));
  assert.ok(inbox.unread >= 2);
  await pc.setViewportSize({ width: 1280, height: 820 });
  await pc.getByRole("button", { name: "Kotak masuk", exact: true }).click();
  await pc.locator(".inbox-list li.unread").first().waitFor();
  if (process.env.ABUD_SHOT) await pc.screenshot({ path: process.env.ABUD_SHOT });
  await pc.getByRole("button", { name: "Tandai semua dibaca" }).click();
  await pc.waitForFunction(() => !document.querySelector(".inbox-list li.unread"));
  assert.equal((await pc.evaluate(() => window.abud.call("inboxList"))).unread, 0);
  console.log("PASS: inbox + monitor in Electron: unapproved folder refused, plain-text folder monitor, baseline then new PDF reported (PNG ignored), reminder in inbox, mark all read in the UI. Real timers; Gmail not exercised.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
}
