// Electron, no Ollama: manifest v2 health of imported skills on this OS, and /skill refusing a skill made for another OS.
import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path"; import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-skill-health-"));
writeFileSync(join(root, "imported-skills.json"), JSON.stringify([{ name: "hanya-windows", description: "d", license: "MIT", guide: "Tulis rapi.", manifest: { os: ["windows"] } }, { name: "semua-os", description: "d", license: "MIT", guide: "Tulis rapi." }]));
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root, OLLAMA_HOST: "127.0.0.1:9" } });
  const pc = await app.firstWindow(); await pc.waitForFunction(() => !!window.abud);
  const list = await pc.evaluate(() => window.abud.call("importedSkillList"));
  console.log(JSON.stringify(list));
  assert.equal(list.find((x) => x.name === "hanya-windows").health.status, "tidak-didukung");
  assert.equal(list.find((x) => x.name === "semua-os").health.status, "siap");
  const id = await pc.evaluate(() => window.abud.call("newChat"));
  const r = await pc.evaluate(async (id) => { try { return String(await window.abud.call("chat", { chatId: id, text: "/skill hanya-windows rapikan" })); } catch (e) { return "ERR " + e.message; } }, id);
  console.log(r); assert.match(r, /tidak bisa dipakai di perangkat ini/);
  console.log("PASS skill health in Electron");
} finally { await app?.close(); rmSync(root, { recursive: true, force: true }); }
