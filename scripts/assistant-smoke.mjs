// End-to-end in Electron: "analisis data" on a real CSV and XLSX in an approved folder, and
// "bikin ppt dari teks berikut" producing a real .pptx (python-pptx) listed in the Studio.
// No model runs in this test, so the deck comes from the extractive path. Set ABUD_PYTHON to override.
import { _electron as electron } from "playwright";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-assist-"));
const docs = mkdtempSync(join(tmpdir(), "abud-assist-docs-"));
const python = process.env.ABUD_PYTHON || execFileSync("which", ["python3"]).toString().trim();
const rows = [["Tanggal", "Produk", "Kota", "Unit", "Omzet"]];
for (let m = 1; m <= 3; m++) for (const [p, price] of [["Kopi", 25000], ["Teh", 12000], ["Roti", 9000]]) for (const kota of ["Jakarta", "Bandung"]) rows.push([`2026-0${m}-15`, p, kota, String(10 * m + (kota === "Jakarta" ? 5 : 0)), (price * (10 * m + (kota === "Jakarta" ? 5 : 0))).toLocaleString("id-ID")]);
writeFileSync(join(docs, "penjualan.csv"), rows.map((r) => r.map((c) => `"${c}"`).join(";")).join("\n"));
execFileSync(python, ["-c", "import sys,openpyxl;w=openpyxl.Workbook();s=w.active;s.title='Biaya';s.append(['Bulan','Biaya']);[s.append([f'2026-0{i}',1000000*i]) for i in range(1,7)];w.save(sys.argv[1])", join(docs, "biaya.xlsx")]);
const article = Array.from({ length: 18 }, (_, i) => [`Kota Bandung menambah ${i + 3} titik pengisian kendaraan listrik di area perkantoran tahun ini.`, `Pengguna motor listrik menyebut waktu tunggu pengisian turun menjadi sekitar ${20 + i} menit.`, `Pemerintah daerah menargetkan setiap kecamatan memiliki stasiun pengisian sebelum akhir tahun depan.`][i % 3]).join(" ");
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
  // The home screen runs its start-up voice check 500 ms after load and stops any running turn; let it pass.
  await pc.waitForTimeout(1500);
  const ask = (text) => pc.evaluate(async (text) => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text }); }, text);
  const chatId = await pc.evaluate(() => window.abud.call("newChat"));
  const csv = await pc.evaluate(({ chatId }) => window.abud.call("chat", { chatId, text: "analisis data penjualan.csv" }), { chatId });
  assert.match(csv, /Analisis data: penjualan\.csv/, csv);
  assert.match(csv, /18 baris, 5 kolom/, csv);
  assert.match(csv, /Produk dengan Omzet terbesar: Kopi/, csv);
  assert.match(csv, /Omzet naik/, csv);
  const follow = await pc.evaluate(({ chatId }) => window.abud.call("chat", { chatId, text: "bulan apa omzet paling jelek?" }), { chatId });
  assert.match(follow, /^(?:ABUD_LOCAL_RESULT_V1\n)?Bulan dengan Omzet terendah: Jan 2026 \(Rp1\.150\.000\)/, follow);
  assert.match(follow, /Sumber: penjualan\.csv/, follow);
  const filtered = await pc.evaluate(({ chatId }) => window.abud.call("chat", { chatId, text: "total omzet teh di bandung" }), { chatId });
  assert.match(filtered, /^(?:ABUD_LOCAL_RESULT_V1\n)?Total Omzet \(Teh, Bandung\): Rp720\.000/, filtered);
  const xlsx = await ask("tolong analisa file biaya.xlsx");
  assert.match(xlsx, /biaya\.xlsx · sheet Biaya/, xlsx);
  assert.match(xlsx, /total Rp21\.000\.000/, xlsx);
  const can = await ask("Apa saja yang bisa kamu lakukan, Abud?");
  assert.match(can, /Ini yang bisa gue bantu[\s\S]*cek 5 email terbaru/, can);
  const mail = await ask("kamu bisa cek gak email terbaru saya 5 email terbaru dan cek yang paling penting itu apa aja yang butuh untuk saya cek");
  assert.match(mail, /Gmail belum tersambung ke ABUD[\s\S]*Pengaturan → Integrations/, mail);
  assert.doesNotMatch(mail, /search_web/, mail);
  const missing = await ask("analisis data tidakada.csv");
  assert.match(missing, /tidak ditemukan di folder yang diizinkan/, missing);
  const ppt = await ask("bikin ppt dari teks berikut: " + article);
  assert.match(ppt, /Presentasi dibuat/, ppt);
  const fromReport = await pc.evaluate(({ chatId }) => window.abud.call("chat", { chatId, text: "jadiin ppt yang tadi", workspaceVisible: true }), { chatId });
  assert.match(fromReport, /Presentasi dibuat: Analisis data: penjualan\.csv/, fromReport);
  const saved = await pc.evaluate(({ chatId }) => window.abud.call("chat", { chatId, text: "simpan yang tadi jadi word", workspaceVisible: true }), { chatId });
  assert.match(saved, /Disimpan sebagai Word: Analisis data: penjualan\.csv/, saved);
  const list = await pc.evaluate(() => window.abud.call("studioList"));
  assert.ok(list.documents.some((d) => d.format === "docx" && existsSync(d.path)), "docx of the analysis in Studio");
  assert.equal(list.documents.filter((d) => d.format === "pptx").length, 2);
  const deck = list.documents.find((d) => d.format === "pptx");
  assert.ok(deck && existsSync(deck.path), "pptx written and listed in Studio");
  const count = Number(execFileSync(python, ["-c", "import sys;from pptx import Presentation;print(len(Presentation(sys.argv[1]).slides))", deck.path]).toString());
  assert.ok(count >= 3, "pptx has slides: " + count);
  console.log(`PASS: assistant in Electron: CSV + XLSX analysed with exact totals, follow-up questions answered from the same rows, email request without Gmail explains how to connect, unknown file refused, PPT from text and from the previous analysis written as real .pptx (${count} slides), analysis saved as .docx, all listed in Studio.`);
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
  rmSync(docs, { recursive: true, force: true });
}
