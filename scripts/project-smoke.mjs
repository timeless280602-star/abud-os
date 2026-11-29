// End-to-end in Electron, two launches on the same temp profile (ABUD_TEST_DATA, never the real one), no AI:
// "mulai proyek", a decision, a next action and an ordinary request are stored in the Memory Core; after a
// restart "lanjutkan proyek yang kemarin" returns the brief with all of them.
import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-project-"));
const launch = async () => {
  const app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow(); await pc.waitForFunction(() => !!window.abud); await pc.waitForTimeout(1500);
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false } }); });
  return { app, pc };
};
const say = (pc, chatId, text) => pc.evaluate(async ({ chatId, text }) => String(await window.abud.call("chat", { chatId, text })), { chatId, text });
let app;
try {
  let pc; ({ app, pc } = await launch());
  const chat = await pc.evaluate(() => window.abud.call("newChat"));
  assert.match(await say(pc, chat, "mulai proyek Website Toko Kopi"), /dimulai/);
  assert.match(await say(pc, chat, "keputusan: logo hitam merah"), /Keputusan dicatat/);
  assert.match(await say(pc, chat, "langkah berikutnya: beli domain"), /dicatat/);
  await say(pc, chat, "hitung 12 x 7").catch(() => "");
  assert.match(await say(pc, chat, "checkpoint: halaman menu jadi"), /Checkpoint/);
  await app.close(); app = undefined;
  assert.ok(existsSync(join(root, "abud-core.db")), "Memory Core uses SQLite in Electron");
  ({ app, pc } = await launch());
  const fresh = await pc.evaluate(() => window.abud.call("newChat"));
  const brief = await say(pc, fresh, "lanjutkan proyek yang kemarin");
  for (const want of [/Website Toko Kopi/, /logo hitam merah/, /beli domain/, /halaman menu jadi/]) assert.match(brief, want, brief);
  assert.match(await say(pc, fresh, "selesai: beli domain"), /beres/);
  assert.match(await say(pc, fresh, "proyek aktif apa"), /Sudah beres:\n- beli domain/);
  console.log("PASS: project workspace survives a restart in Electron: start, decision, next action, checkpoint, then 'lanjutkan proyek yang kemarin' returns the brief; 'selesai: …' resolves the next action. No AI involved.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
