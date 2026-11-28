// F11 end-to-end in Electron: a document made from a template lands in the Studio, is edited in the UI
// and saved as version 2 in another format; both files exist and v1 is untouched. Uses the system
// python3 with python-docx installed (set ABUD_PYTHON to override).
import { _electron as electron } from "playwright";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-studio-"));
const docs = mkdtempSync(join(tmpdir(), "abud-studio-docs-"));
const python = process.env.ABUD_PYTHON || execFileSync("which", ["python3"]).toString().trim();
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ dialog, shell }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); shell.openPath = async () => ""; shell.showItemInFolder = () => {}; });
  await pc.evaluate(async ({ docs, python }) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, enableTools: true, skillFiles: true, skillDocuments: true, skillPython: python, skillFolders: [docs] } });
  }, { docs, python });
  const saved = await pc.evaluate(async () => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text: "/template simpan notulen-rapat; nama_rapat=Evaluasi Q3; tanggal=28 November; keputusan=Anggaran naik 10%" }); });
  assert.match(saved, /Dokumen dibuat dari template/, saved);
  const list = await pc.evaluate(() => window.abud.call("studioList"));
  assert.equal(list.documents.length, 1);
  const v1 = list.documents[0];
  assert.equal(v1.origin, "template");
  assert.equal(v1.format, "docx");
  assert.ok(existsSync(v1.path) && statSync(v1.path).size > 1000, "real docx written");
  const v1Bytes = readFileSync(v1.path);
  await pc.setViewportSize({ width: 1280, height: 860 });
  await pc.getByRole("button", { name: "Studio dokumen", exact: true }).click();
  await pc.getByRole("button", { name: /Notulen Evaluasi Q3/ }).click();
  await pc.getByLabel(/^Isi/).fill("# Ringkasan\nAnggaran naik 10%.\n- Tim pemasaran menyiapkan rencana\n## Tindak lanjut\nRapat lanjutan 5 Desember.");
  await pc.getByLabel("Format").selectOption("md");
  await pc.getByRole("button", { name: "Simpan versi baru" }).click();
  await pc.getByRole("status").filter({ hasText: "Tersimpan sebagai versi 2" }).waitFor();
  await pc.getByRole("heading", { name: "Tindak lanjut" }).waitFor();
  if (process.env.ABUD_SHOT) await pc.screenshot({ path: process.env.ABUD_SHOT });
  const hist = await pc.evaluate((family) => window.abud.call("studioHistory", family), v1.family);
  assert.deepEqual(hist.map((h) => [h.version, h.format]), [[2, "md"], [1, "docx"]]);
  assert.match(readFileSync(hist[0].path, "utf8"), /^# Notulen Evaluasi Q3 28 November\n\n# Ringkasan/);
  assert.ok(readFileSync(v1.path).equals(v1Bytes), "v1 file unchanged");
  await pc.getByRole("button", { name: "Buka file" }).click();
  await pc.getByRole("button", { name: "Hapus dari studio" }).click();
  await pc.getByRole("status").filter({ hasText: "File di disk tidak dihapus" }).waitFor();
  assert.ok(existsSync(v1.path) && existsSync(hist[0].path));
  assert.equal((await pc.evaluate(() => window.abud.call("studioList"))).documents.length, 0);
  console.log("PASS: studio in Electron: template document (real .docx via python-docx) listed, edited in the UI, saved as v2 .md with live preview, v1 untouched, forget keeps files.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
  rmSync(docs, { recursive: true, force: true });
}
