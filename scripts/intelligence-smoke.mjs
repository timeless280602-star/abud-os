// F02 self-correction end-to-end in Electron: a fixture model answer with a wrong sum and a false
// "already saved" claim gets a visible correction note in the saved conversation. Mocked provider.
import { _electron as electron } from "playwright";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-selfcheck-"));
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ safeStorage, dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "test-vault";
    safeStorage.encryptString = (s) => Buffer.from("TEST:" + s);
    safeStorage.decryptString = (b) => b.toString().slice(5);
    globalThis.__council = 0;
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("/api/tags")) return Response.json({ models: [{ name: "qwen3:4b", size: 2.5e9, digest: "a".repeat(64), details: { parameter_size: "4B" } }] });
      if (String(url).includes("127.0.0.1:11434") || String(url).includes("localhost:11434")) {
        // Fixture local model: three expert JSON answers, then the moderator.
        const n = ++globalThis.__council;
        const answers = [
          { pilihan: "SQLite", alasan: ["Satu kasir, tanpa server."], risiko: "Sulit jika cabang bertambah.", keyakinan: 4 },
          { pilihan: "Postgres", alasan: ["Siap multi-kasir."], risiko: "Perlu dirawat.", keyakinan: 3 },
          { pilihan: "SQLite", alasan: ["Paling cepat dipasang."], risiko: "Backup manual.", keyakinan: 5 },
        ];
        const content = n <= 3 ? JSON.stringify(answers[n - 1]) : "Kesepakatan: mulai sederhana. Perbedaan: skala cabang. Rekomendasi: SQLite dulu. Yang perlu dicek: rencana cabang.";
        return new Response("data: " + JSON.stringify({ choices: [{ delta: { content }, finish_reason: "stop" }] }) + "\n\ndata: [DONE]\n\n");
      }
      if (!String(url).includes("api.groq.com")) return new Response("", { status: 503 });
      const body = JSON.parse(init.body);
      (globalThis.__groq ??= []).push({ effort: body.reasoning_effort, max: body.max_completion_tokens, system: body.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n") });
      const text = "Untuk belanja bulanan: 3 x 45.000 = 125.000 rupiah. Sudah saya simpan ke catatan kamu.";
      return new Response("data: " + JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }] }) + "\n\ndata: [DONE]\n\n");
    };
  });
  const ask = async (selfCheck) => pc.evaluate(async (selfCheck) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, groqFreeChat: true, localFallback: false, selfCheck }, groqKey: "fixture" });
    const id = await window.abud.call("newChat");
    await window.abud.call("chat", { chatId: id, text: "tolong bantu jelaskan rencana belanja bulanan keluarga kami" });
    const snap = await window.abud.call("snapshot");
    const c = snap.conversations.find((x) => x.id === id);
    return c.messages.at(-1).content;
  }, selfCheck);
  const checked = await ask(true);
  assert.match(checked, /Koreksi ABUD/);
  assert.match(checked, /= 135\.000, bukan 125\.000/);
  assert.match(checked, /Tidak ada tindakan yang dijalankan/);
  assert.ok(checked.startsWith("Untuk belanja bulanan: 3 x 45.000 = 125.000"), "original text is kept, not silently rewritten");
  // F01: the depth plan reaches the provider request (effort, budget, guidance).
  const plain = await app.evaluate(() => globalThis.__groq.at(-1));
  assert.equal(plain.effort, "low");
  await pc.evaluate(async () => { const id = await window.abud.call("newChat"); await window.abud.call("chat", { chatId: id, text: "pikirkan matang-matang: sebaiknya saya pindah kerja ke kota lain atau tidak?" }); });
  const deep = await app.evaluate(() => globalThis.__groq.at(-1));
  assert.equal(deep.effort, "medium");
  assert.equal(deep.max, 2048);
  assert.match(deep.system, /Kedalaman: mendalam/);
  const off = await ask(false);
  assert.doesNotMatch(off, /Koreksi ABUD/);
  // F04: expert council on the (fixture) local model, with the vote counted in code.
  const council = await pc.evaluate(async () => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, groqFreeChat: false, enableTools: true, localBackend: "ollama", ollamaModel: "qwen3:4b", localFallback: true }, groqKey: "fixture" });
    const id = await window.abud.call("newChat");
    // Local results are shown in the workspace report panel, not stored as chat messages (existing privacy design).
    return window.abud.call("chat", { chatId: id, text: "/council untuk aplikasi kasir satu toko lebih baik pakai Postgres atau SQLite?" });
  });
  assert.match(council, /SQLite: 2 suara \(bobot keyakinan 9\)/, council);
  assert.match(council, /Postgres: 1 suara/);
  assert.match(council, /Unggul: SQLite/);
  assert.match(council, /^ABUD_LOCAL_RESULT_V1\n/);
  assert.match(council, /MODERATOR\nKesepakatan/);
  assert.equal(await app.evaluate(() => globalThis.__council), 4);
  // F25: every model call above landed in the local usage ledger (fixture reports no usage, so estimated).
  const usage = await pc.evaluate(() => window.abud.call("usageReport"));
  assert.ok(usage.byProvider.ollama.calls >= 4, JSON.stringify(usage.byProvider));
  assert.ok(usage.week.estimatedCalls >= 4);
  assert.equal(usage.costRupiah, 0);
  const usageText = await pc.evaluate(async () => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text: "pemakaian AI hari ini" }); });
  assert.match(usageText, /Biaya: Rp0/);
  assert.match(usageText, /perkiraan/);
  console.log("PASS: usage report: council calls counted (estimated tokens), Rp0, chat command answers locally.");
  // F12: local file index over an approved folder (outside the data dir), built only on request.
  const docs = mkdtempSync(join(tmpdir(), "abud-docs-"));
  mkdirSync(join(docs, "Kantor"));
  writeFileSync(join(docs, "Kantor", "notulen evaluasi.md"), "Keputusan: anggaran pemasaran naik 10% mulai Januari.");
  writeFileSync(join(docs, ".env"), "GROQ=anggaran");
  try {
    const fileAnswer = await pc.evaluate(async (folder) => {
      const s = await window.abud.call("snapshot");
      await window.abud.call("saveSettings", { preferences: { ...s.preferences, skillFolders: [folder] } });
      const id = await window.abud.call("newChat");
      const built = await window.abud.call("chat", { chatId: id, text: "indeks file saya" });
      const found = await window.abud.call("chat", { chatId: id, text: "cari file tentang anggaran pemasaran" });
      return { built, found, ui: await window.abud.call("fileSearch", "anggaran") };
    }, docs);
    assert.match(fileAnswer.built, /Indeks file diperbarui: 1 file/);
    assert.match(fileAnswer.found, /notulen evaluasi\.md/);
    assert.match(fileAnswer.found, /anggaran pemasaran naik 10%/);
    assert.doesNotMatch(fileAnswer.found, /\.env/);
    assert.equal(fileAnswer.ui.hits.length, 1);
    console.log("PASS: file intelligence: approved folder indexed on request (secret-like .env skipped), plain-text search with snippet.");
  } finally { rmSync(docs, { recursive: true, force: true }); }
  // F24: one-click install from the built-in gallery into the imported-skill library.
  {
    const r = await pc.evaluate(async () => { const before = await window.abud.call("skillGalleryList"); const msg = await window.abud.call("skillGalleryInstall", "ringkas-rapat"); return { before, msg, after: await window.abud.call("skillGalleryList"), lib: await window.abud.call("importedSkillList") }; });
    assert.ok(r.before.length >= 8 && r.before.every((g) => !g.installed && g.review.length === 0));
    assert.match(r.msg, /\/skill ringkas-rapat/);
    assert.equal(r.after.find((g) => g.name === "ringkas-rapat").installed, true);
    assert.deepEqual(r.lib.map((x) => x.name), ["ringkas-rapat"]);
    await pc.getByRole("button", { name: "Pengaturan", exact: true }).click();
    await pc.getByRole("button", { name: "Skills & Runtime" }).click();
    await pc.getByRole("heading", { name: "Galeri skill" }).waitFor();
    if (process.env.ABUD_SHOT_GALLERY) { await pc.setViewportSize({ width: 1280, height: 900 }); await pc.locator(".skill-gallery").screenshot({ path: process.env.ABUD_SHOT_GALLERY }); }
    console.log("PASS: skill gallery: built-in guides pass Skill Guardian, one-click install lands in the skill library, gallery shown in Settings.");
  }
  // F14: templates fill deterministically; missing fields stay visible.
  const tpl = await pc.evaluate(async () => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text: "/template pakai notulen-rapat; nama_rapat=Evaluasi Q3; peserta=Bara, Sinta" }); });
  assert.match(tpl, /Notulen Evaluasi Q3/);
  assert.match(tpl, /Peserta: Bara, Sinta/);
  assert.match(tpl, /\[isi tanggal\]/);
  assert.match(tpl, /Belum diisi/);
  console.log("PASS: template library: /template pakai fills a built-in template with visible placeholders for missing fields.");
  console.log("PASS: expert council in Electron: three independent experts and a moderator on a fixture local model, vote counted in code.");
  console.log("PASS: adaptive thinking: a deep-thinking cue raises Groq reasoning effort and budget (mocked provider).");
  console.log("PASS: self-correction in Electron: wrong arithmetic and an unbacked action claim from a (mocked) Groq answer get a visible correction note; the setting turns it off. Mocked provider, not a live model.");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
