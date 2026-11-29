// End-to-end in Electron, two launches on the same temporary profile (ABUD_TEST_DATA), with a MOCK
// OpenAI-compatible server standing in for 9Router (not a real model, no Ollama). Checks the Mastra-style
// memory layer survives a real app restart:
//  1. a fact said in passing goes to the working-memory profile; the model's <working_memory> block is
//     stored and never shown to the user;
//  2. after restart, a new chat's system prompt carries that profile and the relevant earlier turn from
//     another chat (cross-chat recall, BM25, no Ollama);
//  3. "apa yang kamu ingat tentang aku?" lists the profile, locally;
//  4. "lupakan semua tentang aku" asks first (a suspended workflow), the question survives a restart,
//     and "ya" in the same chat clears the memory.
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(), "abud-memory-"));
const seen = [];
const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const json = JSON.parse(body || "{}");
    seen.push(json);
    const all = JSON.stringify(json.messages ?? []);
    const last = String(json.messages?.filter((m) => m.role === "user").at(-1)?.content ?? "");
    let text = "Siap.";
    if (/Lombok/.test(last) && !/bawa apa/.test(last)) text = "Desember itu musim hujan di Lombok, jadi siapkan jas hujan.";
    else if (/desainer/.test(last)) text = "Mantap! Ini tiga ide logo minimalis.\n<working_memory># Profil Pengguna\n- **Nama**: Bara\n- **Pekerjaan**: desainer grafis\n- **Minat**: kopi</working_memory>";
    else if (/bawa apa/.test(last)) text = /musim hujan/.test(all) ? "Bawa jas hujan, karena Desember musim hujan." : "Bawa baju santai.";
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

async function launch() {
  const app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
  });
  // The home screen's start-up voice check aborts a turn that starts too early.
  await pc.waitForTimeout(1500);
  return { app, pc };
}
const settings = (pc) =>
  pc.evaluate(async (port) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, routerEnabled: true, routerBaseUrl: `http://127.0.0.1:${port}/v1`, routerModel: "Abud-Combo" } });
  }, port);
const newChat = (pc) => pc.evaluate(() => window.abud.call("newChat"));
const say = (pc, chatId, text) => pc.evaluate(async ([chatId, text]) => String(await window.abud.call("chat", { chatId, text })), [chatId, text]);
const systemOf = (req) => (req.messages ?? []).filter((m) => m.role === "system").map((m) => String(m.content)).join("\n");

let run;
try {
  // Launch 1
  run = await launch();
  await settings(run.pc);
  const trip = await newChat(run.pc);
  const a1 = await say(run.pc, trip, "rencana liburan ke Lombok bulan Desember nih");
  assert.match(a1, /musim hujan/, a1);
  const work = await newChat(run.pc);
  const a2 = await say(run.pc, work, "oh iya aku kerja sebagai desainer grafis, bantu aku cari ide logo");
  assert.match(a2, /ide logo/, a2);
  assert.doesNotMatch(a2, /working_memory|Pekerjaan/, "the memory block is never shown: " + a2);
  await run.app.close();
  run = undefined;

  // Launch 2: same profile folder = restart.
  run = await launch();
  const fresh = await newChat(run.pc);
  const before = seen.length;
  const a3 = await say(run.pc, fresh, "jadi liburan ke Lombok enaknya bawa apa?");
  const req = seen.slice(before).at(-1);
  assert.ok(req, "the model was called after restart");
  const sys = systemOf(req);
  assert.match(sys, /desainer grafis/, "working memory reached the prompt after restart");
  assert.match(sys, /musim hujan/, "cross-chat recall reached the prompt after restart");
  assert.match(a3, /jas hujan/, a3);
  const remembered = await say(run.pc, fresh, "apa yang kamu ingat tentang aku?");
  assert.match(remembered, /desainer grafis/, remembered);
  assert.match(remembered, /Bara/, remembered);

  const forgetChat = await newChat(run.pc);
  const ask = await say(run.pc, forgetChat, "lupakan semua tentang aku");
  assert.match(ask, /Yakin/, ask);
  await run.app.close();
  run = undefined;

  // Launch 3: the pending question survives the restart.
  run = await launch();
  const done = await say(run.pc, forgetChat, "iya");
  assert.match(done, /sudah gue hapus/, done);
  const empty = await say(run.pc, forgetChat, "apa yang kamu ingat tentang aku?");
  assert.doesNotMatch(empty, /desainer/, empty);
  console.log(
    "PASS: memory survives restart in Electron (3 launches, same temp profile, mock 9Router, no Ollama): passing fact + model <working_memory> block stored and hidden, profile and cross-chat recall in the prompt after restart, local 'apa yang kamu ingat' lists the profile, 'lupakan semua' asks first and the pending question survives a restart before 'iya' clears memory. Mock server only; real 9Router/Groq are not exercised.",
  );
} finally {
  await run?.app.close();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
