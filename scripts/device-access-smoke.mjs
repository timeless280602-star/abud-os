// End-to-end in Electron: full device access. Off by default; granted only through the native dialog
// (stubbed to "Izinkan" here); the home folder is indexed including words inside a real .docx and .pdf;
// key-like files stay out; "buka file …" opens the match through the OS shell (stubbed and recorded);
// executables are never opened; revoking hides everything outside the approved folders at once.
// Uses a temporary home folder and ABUD_TEST_DATA, never the real profile. Set ABUD_PYTHON to override.
import { _electron as electron } from "playwright";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-access-"));
const home = mkdtempSync(join(tmpdir(), "abud-access-home-"));
const python = process.env.ABUD_PYTHON || execFileSync("which", ["python3"]).toString().trim();
mkdirSync(join(home, "Documents", "Kantor"), { recursive: true });
mkdirSync(join(home, ".ssh"), { recursive: true });
execFileSync(python, ["-c", "import sys,docx;d=docx.Document();d.add_paragraph('Rencana anggaran zamrudkencana untuk kuartal pertama.');d.save(sys.argv[1])", join(home, "Documents", "Kantor", "laporan-keuangan.docx")]);
execFileSync(python, ["-c", "import sys;from reportlab.pdfgen import canvas;c=canvas.Canvas(sys.argv[1]);c.drawString(72,720,'Notulen rapat safirbiru tanggal lima');c.save()", join(home, "Documents", "notulen.pdf")]);
writeFileSync(join(home, "Documents", "passwords.txt"), "rahasia zamrudkencana");
writeFileSync(join(home, ".ssh", "config"), "Host zamrudkencana");
writeFileSync(join(home, "Documents", "laporan-keuangan.exe"), "MZ");
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ app, dialog, shell }, home) => {
    app.setPath("home", home);
    globalThis.__dialogs = 0; globalThis.__opened = [];
    dialog.showMessageBox = async () => { globalThis.__dialogs++; return { response: 1, checkboxChecked: false }; };
    shell.openPath = async (p) => { globalThis.__opened.push(p); return ""; };
  }, home);
  await pc.evaluate(async ({ python }) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, enableTools: true, skillFiles: true, skillDocuments: true, skillPython: python, skillFolders: [] } });
  }, { python });
  await pc.waitForTimeout(1500);
  const ask = (text) => pc.evaluate(async (text) => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text }); }, text);

  assert.match(await ask("status akses penuh"), /belum aktif/);
  assert.match(await ask("buka file laporan keuangan"), /Belum ada folder yang diizinkan|tidak ditemukan/);
  const granted = await ask("izinkan akses penuh");
  assert.match(granted, /Akses penuh aktif/, granted);
  assert.equal(await app.evaluate(() => globalThis.__dialogs), 1, "native confirmation shown once");
  const status = await pc.evaluate(() => window.abud.call("deviceAccessStatus"));
  assert.equal(status.enabled, true);
  assert.ok(status.roots.includes(home), "home folder is a root: " + status.roots);

  const built = await ask("indeks file saya");
  assert.match(built, /Indeks file diperbarui/, built);
  const inDocx = await ask("cari file zamrudkencana");
  assert.match(inDocx, /laporan-keuangan\.docx/, inDocx);
  assert.doesNotMatch(inDocx, /passwords\.txt|config/, "key-like files and .ssh stay out");
  const inPdf = await ask("cari file safirbiru");
  assert.match(inPdf, /notulen\.pdf/, inPdf);

  const opened = await ask("buka file laporan keuangan");
  assert.match(opened, /^(?:ABUD_LOCAL_RESULT_V1\n)?Membuka laporan-keuangan\.docx/, opened);
  const paths = await app.evaluate(() => globalThis.__opened);
  assert.equal(paths.length, 1);
  assert.match(paths[0], /laporan-keuangan\.docx$/, "the document, never the .exe");

  assert.match(await ask("daftar aplikasi"), /aplikasi/);
  const revoked = await ask("cabut akses penuh");
  assert.match(revoked, /Akses penuh dicabut/, revoked);
  assert.doesNotMatch(await ask("cari file zamrudkencana"), /laporan-keuangan\.docx/, "results outside approved folders vanish on revoke");
  assert.equal((await pc.evaluate(() => window.abud.call("deviceAccessStatus"))).enabled, false);
  console.log("PASS: full device access in Electron: off by default, granted through one native confirmation, home folder indexed with words inside a real .docx and .pdf, .ssh and password files excluded, \"buka file\" opened the document (not the .exe) through the OS shell (stubbed), revoke hides results at once. Temporary home; app launching covered by unit tests only.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
}
