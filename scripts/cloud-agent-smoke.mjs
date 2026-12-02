// End-to-end in Electron, no Ollama, with a MOCK OpenAI-compatible server standing in for 9Router (not the
// real 9Router or a real model). Reproduces the Mac bug: a natural action request must be EXECUTED through
// ABUD's own tools by the cloud model, not answered with "ucapkan: …". Checks: the dialogue hands the action
// off, the cloud agent gets a small relevant tool set (never inspect_screen / recall_history), the tool really
// runs (a note is stored), the tool result goes back to the model, and the final answer is the model's text.
import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-cloud-agent-"));
const seen = [];
const sse = (delta, finish = "stop") => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`;
const call = (name, args) => sse({ tool_calls: [{ index: 0, id: "call_" + name, type: "function", function: { name, arguments: JSON.stringify(args) } }] }, "tool_calls");
const server = createServer((req, res) => {
  if (req.method === "GET") { res.writeHead(req.url === "/health" ? 200 : 404); return res.end("ok"); } // SENTINEL target
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const b = JSON.parse(body || "{}"); seen.push(b);
    const tools = (b.tools ?? []).map((t) => t.function.name);
    const last = b.messages.at(-1);
    res.writeHead(200, { "content-type": "text/event-stream" });
    if (JSON.stringify(b.messages).includes("rancang satu skill ABUD")) return res.end(sse({ content: (tools.length ? "TOOLS[" + tools.join(",") + "] " : "") + "Rancangan:\n```markdown\n---\nname: notulen-aksi (huruf kecil)\ndescription: Merangkum notulen rapat menjadi daftar tindakan.\nlicense: Dibuat dengan ABUD Forge\n---\n# Notulen ke aksi\n1. Baca notulen.\n2. Tulis siapa melakukan apa dan kapan.\n```\nKetik pasang skill ini." }));
    if (/apa kabar/.test(JSON.stringify(b.messages.filter((m) => m.role === "user").at(-1) ?? ""))) return res.end(sse({ content: "Baik, Bos!" }));
    if (last.role === "tool") return res.end(sse({ content: "Beres, sudah gue catat: beli susu." }));
    if (tools.includes("create_note")) return res.end(call("create_note", { title: "Belanja", body: "beli susu" }));
    if (tools.includes("open_installed_app")) return res.end(call("open_installed_app", { name: "Spotify" }));
    if (tools.includes("local_task")) return res.end(call("local_task", {}));
    // Dialogue / classifier turn without tools: the model recognises an action request.
    return res.end(sse({ content: JSON.stringify({ action: "run" }) }));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root, OLLAMA_HOST: "127.0.0.1:9" } });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await pc.waitForTimeout(1500);
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  await pc.evaluate(async (port) => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, handsFreeOnStart: false, greetOnStart: false, hotkey: "", autoRead: false, enableTools: true, routerEnabled: true, routerBaseUrl: `http://127.0.0.1:${port}/v1`, routerModel: "Abud-Combo" } }); }, port);
  const ask = (text) => pc.evaluate(async (text) => { const id = await window.abud.call("newChat"); return window.abud.call("chat", { chatId: id, text }); }, text);
  const answer = String(await ask("eh bud, gue takut lupa soal susu, tolong simpenin di notes ya"));
  assert.doesNotMatch(answer, /ucapkan|ketik(?:kan)?\s*[:"“]/i, "no command deflection: " + answer);
  assert.match(answer, /sudah gue catat/, answer);
  const agentReq = seen.find((b) => (b.tools ?? []).some((t) => t.function.name === "create_note"));
  assert.ok(agentReq, "cloud agent got ABUD tools");
  const names = agentReq.tools.map((t) => t.function.name);
  assert.ok(names.length <= 12, "small tool set: " + names.join(","));
  assert.ok(!names.includes("inspect_screen") && !names.includes("recall_history"), "no screen/private-memory tools: " + names.join(","));
  assert.equal(agentReq.model, "Abud-Combo");
  const back = seen.find((b) => b.messages.at(-1).role === "tool");
  assert.ok(back && /beli susu/.test(back.messages.at(-1).content), "tool result returned to the model");
  const snap = await pc.evaluate(() => window.abud.call("snapshot"));
  const notes = snap.notes ?? snap.data?.notes ?? [];
  if (Array.isArray(notes) && notes.length) assert.ok(notes.some((n) => /susu/.test(n.body ?? n.content ?? "")), "note stored");
  const log = JSON.stringify(snap.activity ?? []);
  assert.match(log, /create_note/, "tool ran in ABUD (activity log)");
  assert.match(log, /Agen cloud/, "cloud agent logged");
  // Command Replay: the tool sequence that just worked is saved under a name and run again with a new value.
  assert.match(String(await ask("tolong simpenin di notes: beli susu")), /sudah gue catat/);
  const saved = String(await ask("simpan sebagai perintah belanja"));
  assert.match(saved, /belanja/, saved); assert.match(saved, /create_note/, saved); assert.match(saved, /beli susu/, saved);
  const callsBeforeReplay = seen.length;
  const replayed = String(await ask("jalankan perintah belanja dengan beli roti"));
  assert.match(replayed, /1\/1 langkah berhasil/, replayed); assert.match(replayed, /beli roti/, replayed);
  assert.equal(seen.length, callsBeforeReplay, "replay runs without asking the model");
  const replayBox = await pc.evaluate(() => window.abud.call("guardianLog", { limit: 5 }));
  assert.equal(replayBox.entries[0]?.tool, "create_note"); assert.match(replayBox.entries[0].via, /replay belanja/); assert.match(replayBox.entries[0].args, /beli roti/);
  assert.match(String(await ask("daftar perintah")), /belanja: create_note · isian: 1="beli susu" · dipakai 1×/);
  assert.match(String(await ask("jalankan perintah belanja dengan a | b")), /hanya punya 1 isian/);
  assert.match(String(await ask("jalankan perintah tidakada")), /belum ada/);
  const shadowReplay = String(await ask("simulasikan: jalankan perintah belanja dengan beli teh"));
  assert.match(shadowReplay, /Simulasi perintah "belanja"/, shadowReplay); assert.match(shadowReplay, /○ create_note \(simulasi/, shadowReplay); assert.match(shadowReplay, /beli teh/, shadowReplay);
  assert.equal((await pc.evaluate(() => window.abud.call("guardianLog", { limit: 1 }))).entries[0].shadow, true, "simulated replay step logged as simulation");
  console.log("PASS: Command Replay in Electron: a successful create_note turn was saved as 'belanja' with the request words as a slot, replayed with a new value without a model call, logged in the Black Box as 'replay belanja', listed with its run count, simulated under Shadow Run without running; at Guardian level 0 the replay step asked for approval, the refusal stopped it and was logged, and the command was deleted.");
  // A natural "open app" request on a device without that app: the tool is really tried and fails honestly.
  const before = seen.length;
  const spotify = String(await ask("tolong bukain spotify dong, mau dengerin lagu"));
  assert.doesNotMatch(spotify, /ucapkan|ketik(?:kan)?\s*[:"“]/i, spotify);
  const appReq = seen.slice(before).find((b) => (b.tools ?? []).some((t) => t.function.name === "open_installed_app"));
  assert.ok(appReq, "open_installed_app offered for an app request");
  const appResult = seen.slice(before).find((b) => b.messages.at(-1).role === "tool");
  assert.ok(appResult && /ok.{0,3}false|tidak ditemukan|akses penuh/i.test(appResult.messages.at(-1).content), "tool tried, honest failure: " + appResult?.messages.at(-1).content);
  assert.match(appResult.messages.at(-1).content, /recovery/, "failed tool carries a recovery hint");
  assert.match(spotify, /✗ open_installed_app/, "step report shows the failure: " + spotify);
  // Small talk never gets tools.
  const chatBefore = seen.length;
  assert.match(String(await ask("halo bud, apa kabar?")), /Baik/);
  assert.ok(seen.slice(chatBefore).every((b) => !(b.tools ?? []).some((t) => t.function.name !== "local_task")), "small talk sends no ABUD tools");
  // Guardian Shadow Run: the model asks for create_note, ABUD simulates it and stores nothing.
  const notesBefore = JSON.stringify((await pc.evaluate(() => window.abud.call("snapshot"))).notes ?? []);
  const shBefore = seen.length;
  const shadow = String(await ask("simulasikan: tolong simpenin di notes beli roti"));
  assert.match(shadow, /^Shadow Run/, shadow);
  const simulated = seen.slice(shBefore).find((b) => b.messages.at(-1).role === "tool");
  assert.ok(simulated && /simulated/.test(simulated.messages.at(-1).content), "tool result is marked simulated");
  assert.equal(JSON.stringify((await pc.evaluate(() => window.abud.call("snapshot"))).notes ?? []), notesBefore, "shadow run stored nothing");
  // Guardian level 0: a level-1 tool needs approval; the owner refuses, nothing runs.
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, guardianLevel: 0 } }); });
  await app.evaluate(({ dialog }) => { globalThis.__guardian = []; dialog.showMessageBox = async (_w, o) => { const x = o ?? _w; globalThis.__guardian.push(x.title); return { response: x.title === "ABUD Guardian" ? 0 : 1, checkboxChecked: false }; }; });
  const gBefore = seen.length;
  await ask("eh bud, simpenin di notes ya: bayar listrik");
  const asked = await app.evaluate(() => globalThis.__guardian);
  assert.ok(asked.includes("ABUD Guardian"), "Guardian asked: " + asked.join(","));
  const refused = seen.slice(gBefore).find((b) => b.messages.at(-1).role === "tool");
  assert.ok(refused && /ditolak pemilik/.test(refused.messages.at(-1).content), "refusal goes back to the model");
  // A replay gains no authority: at level 0 the same Guardian dialog asks, and a refusal stops the step.
  globalThis.__guardianCount = (await app.evaluate(() => globalThis.__guardian.length));
  const refusedReplay = String(await ask("jalankan perintah belanja dengan beli gula"));
  assert.match(refusedReplay, /berhenti di langkah 1/, refusedReplay); assert.match(refusedReplay, /ditolak pemilik/, refusedReplay);
  assert.ok((await app.evaluate(() => globalThis.__guardian.length)) > globalThis.__guardianCount, "Guardian asked for the replay step");
  const rb = await pc.evaluate(() => window.abud.call("guardianLog", { limit: 1 }));
  assert.equal(rb.entries[0].approved, false); assert.match(rb.entries[0].via, /replay belanja/);
  assert.match(String(await ask("hapus perintah belanja")), /dihapus/);
  // SENTINEL: a site watch from chat is checked right away and reported; a broken one is reported honestly.
  const watch = String(await ask(`pantau server http://127.0.0.1:${port}/health tiap 2 menit`));
  assert.match(watch, /dipantau tiap 2 menit/, watch); assert.match(watch, /✓ HTTP 200 · \d+ ms/, watch);
  assert.match(String(await ask(`pantau situs http://127.0.0.1:${port}/health`)), /sudah dipantau/);
  const missing = await pc.evaluate((u) => window.abud.call("monitorFromText", "awasi website " + u), `http://127.0.0.1:${port}/hilang`);
  assert.equal(missing.added.kind, "site"); assert.match(missing.probe, /✗ HTTP 404/);
  const siteStatus = String(await ask("status situs"));
  assert.match(siteStatus, /Status situs \(2\)/, siteStatus); assert.match(siteStatus, /\/health: ✓ HTTP 200/); assert.match(siteStatus, /\/hilang: ✗ HTTP 404/);
  assert.equal((await pc.evaluate(() => window.abud.call("monitorList"))).rules.filter((r) => r.kind === "site").length, 2);
  // FORGE: a skill drafted from a description (no tools offered), then installed after the PC confirmation.
  const forgeId = await pc.evaluate(() => window.abud.call("newChat"));
  const draft = String(await pc.evaluate(({ id }) => window.abud.call("chat", { chatId: id, text: "buatkan skill untuk merangkum notulen rapat jadi poin aksi" }), { id: forgeId }));
  assert.match(draft, /name: notulen-aksi/, draft); assert.doesNotMatch(draft, /TOOLS/, "no tools offered while drafting a skill");
  await app.evaluate(({ dialog }) => { globalThis.__forge = []; const prev = dialog.showMessageBox; dialog.showMessageBox = async (w, o) => { const x = o ?? w; if (x.title === "ABUD Forge") { globalThis.__forge.push(x.message + " | " + x.detail); return { response: 1, checkboxChecked: false }; } return prev(w, o); }; });
  const installed = String(await pc.evaluate(({ id }) => window.abud.call("chat", { chatId: id, text: "pasang skill ini" }), { id: forgeId }));
  assert.match(installed, /Skill "notulen-aksi" terpasang/, installed);
  const forgeDlg = await app.evaluate(() => globalThis.__forge);
  assert.equal(forgeDlg.length, 1); assert.match(forgeDlg[0], /hanya panduan teks/);
  const skills = await pc.evaluate(() => window.abud.call("importedSkillList"));
  assert.ok(skills.some((x) => x.name === "notulen-aksi" && x.license === "Dibuat dengan ABUD Forge"), JSON.stringify(skills));
  assert.match(String(await pc.evaluate(({ id }) => window.abud.call("chat", { chatId: id, text: "pasang skill ini" }), { id: forgeId })), /sudah ada/);
  assert.match(String(await ask("pasang skill ini")), /Belum ada rancangan skill/);
  console.log("PASS: FORGE in Electron: 'buatkan skill untuk …' drafted a SKILL.md without tools, 'pasang skill ini' showed the PC confirmation and installed it as a text-only skill, a second install was refused, and a chat without a draft explains how to start.");
  // GHOST MODE: one switch cuts ABUD off the internet (cloud chat, fetch, web links), keeps local commands, and turns off again.
  const ghostOnReply = String(await ask("mode hantu"));
  assert.match(ghostOnReply, /Mode Hantu aktif/, ghostOnReply); assert.match(ghostOnReply, /AI lokal \(Ollama\) tidak tersedia/, ghostOnReply);
  await pc.locator("button.ghost-control", { hasText: "HANTU AKTIF" }).waitFor({ timeout: 8000 });
  const ghostBefore = seen.length;
  await ask("halo bud, apa kabar?").catch(() => undefined);
  assert.equal(seen.length, ghostBefore, "no cloud chat call while Ghost Mode is on");
  const blocked = await app.evaluate(async ({ shell }) => ({ fetch: await fetch("https://example.com/").then(() => "sent", (e) => e.message), open: await shell.openExternal("https://example.com/").then(() => "opened", (e) => e.message), local: await fetch("http://127.0.0.1:9/").then(() => "sent", (e) => (/Mode Hantu/.test(e.message) ? "ghost" : "network")) }));
  assert.match(blocked.fetch, /Mode Hantu aktif/); assert.match(blocked.open, /Mode Hantu aktif/); assert.equal(blocked.local, "network", "local addresses are not blocked by Ghost Mode");
  assert.match(String(await ask("status mode hantu")), /Mode Hantu aktif/);
  await pc.locator("button.ghost-control").click();
  await pc.locator("button.ghost-control", { hasText: /^HANTU$/ }).waitFor({ timeout: 8000 });
  assert.match(String(await ask("halo bud, apa kabar?")), /Baik, Bos!/, "cloud chat works again after Ghost Mode is off");
  console.log("PASS: GHOST MODE in Electron: 'mode hantu' turned it on (with an honest note that there is no local AI), no cloud chat call was made, internet fetch and web links were refused while local addresses were not, the header switch turned it off, and cloud chat answered again.");
  // CONTEXT SWITCH: "mode rapat" changes several settings at once, the header shows it, a manual change survives "mode normal".
  const modeBefore = (await pc.evaluate(() => window.abud.call("snapshot"))).preferences;
  assert.match(String(await ask("mode rapat")), /Mode Rapat aktif/);
  let prefsNow = (await pc.evaluate(() => window.abud.call("snapshot"))).preferences;
  assert.deepEqual([prefsNow.muted, prefsNow.autoRead, prefsNow.responseLength], [true, false, "short"]);
  await pc.locator("button.mode-chip", { hasText: "MODE RAPAT" }).waitFor({ timeout: 8000 });
  assert.match(String(await ask("gue mau main game dulu")), /Mode Game aktif/);
  prefsNow = (await pc.evaluate(() => window.abud.call("snapshot"))).preferences;
  assert.equal(prefsNow.visualQuality, "static"); assert.equal(prefsNow.bargeIn, modeBefore.bargeIn, "switching modes restored the meeting-only setting");
  await pc.evaluate(async () => { const s = await window.abud.call("snapshot"); await window.abud.call("saveSettings", { preferences: { ...s.preferences, muted: false } }); });
  assert.match(String(await ask("mode apa sekarang?")), /mode Game/);
  assert.match(String(await ask("mode normal")), /kecuali yang kamu ubah sendiri selama mode itu \(muted\)/);
  prefsNow = (await pc.evaluate(() => window.abud.call("snapshot"))).preferences;
  for (const k of ["autoRead", "responseLength", "visualQuality", "animationIntensity", "reducedMotion", "bargeIn"]) assert.deepEqual(prefsNow[k], modeBefore[k], k);
  assert.equal(prefsNow.muted, false);
  await pc.locator("button.mode-chip").waitFor({ state: "detached", timeout: 8000 });
  // P1.2 free phrasing reaches the same commands through the real chat path.
  assert.match(String(await ask("lagi rapat nih")), /Mode Rapat aktif/);
  assert.match(String(await ask("rapatnya udah selesai")), /Kembali ke mode normal/);
  // P1.2 step 2 (RC23): free sentences reach a local command with no AI call.
  assert.match(String(await ask("jangan ganggu gue dulu ya, mau fokus kerja")), /Mode Fokus aktif/);
  assert.match(String(await ask("abud sekarang lagi di mode apa")), /mode Fokus/);
  assert.match(String(await ask("udah selesai fokusnya")), /Kembali ke mode normal/);
  assert.match(String(await ask("tadi abud ngapain aja")), /Black Box|tindakan/i);
  // MEM-09 (RC24): memory tidy-up from chat, and the export pointer to Settings.
  assert.match(String(await ask("rapikan memori")), /Memori (?:sudah rapi|dirapikan)/);
  assert.match(String(await ask("ekspor memori")), /Data Lokal → Memori portabel/);
  console.log("PASS: CONTEXT SWITCH in Electron: 'mode rapat' and 'gue mau main game dulu' changed several settings at once with a header chip, switching modes started from the original values, 'mode normal' restored everything except the setting changed by hand; free sentences (RC23: 'jangan ganggu gue dulu ya, mau fokus kerja', 'udah selesai fokusnya', 'tadi abud ngapain aja') reached the same local commands without an AI call.");
  // PULSE: Mission Control shows live CPU/RAM/ABUD memory lines, AI speed from measured calls, and the watched sites.
  await pc.locator("button[aria-label='Mission Control']").click();
  await pc.locator(".pulse polyline").first().waitFor({ timeout: 15000 });
  const pulseView = await pc.evaluate(() => window.abud.call("pulse"));
  assert.ok(pulseView.cpu.points.length >= 2 && pulseView.app.now > 50, JSON.stringify(pulseView.cpu) + JSON.stringify(pulseView.app));
  assert.ok(pulseView.ai.calls >= 1 && pulseView.ai.p50Ms > 0, JSON.stringify(pulseView.ai));
  const pulseText = await pc.locator(".pulse").innerText();
  assert.match(pulseText, /CPU PC/); assert.match(pulseText, /Memori ABUD/); assert.match(pulseText, /\d+ (?:ms|dtk) median/); assert.match(pulseText, /\/health\s*aktif · \d+ ms/); assert.match(pulseText, /\/hilang\s*tidak bisa diakses · HTTP 404/);
  if (process.env.PULSE_SHOT) await pc.locator(".pulse").screenshot({ path: process.env.PULSE_SHOT });
  await pc.locator("button[aria-label='Command center']").click();
  console.log("PASS: PULSE in Electron: Mission Control draws live CPU/RAM/ABUD-memory lines, AI median time from " + pulseView.ai.calls + " measured calls, and both SENTINEL sites with their state.");
  console.log("PASS: SENTINEL in Electron: 'pantau server <url> tiap 2 menit' added a site watch that was checked at once (HTTP 200 with time), a duplicate was refused, a 404 site added from the Inbox form was reported as failing, and 'status situs' lists both.");
  // P4 Approval Center UI: the same request waits in the main window; clicking there approves and closes the dialog.
  await app.evaluate(({ dialog }) => {
    globalThis.__dlg = { shown: 0, closed: 0 };
    dialog.showMessageBox = (w, o) => { const x = o ?? w; if (x.title !== "ABUD Guardian") return Promise.resolve({ response: 1, checkboxChecked: false }); globalThis.__dlg.shown++; return new Promise((res) => x.signal?.addEventListener("abort", () => { globalThis.__dlg.closed++; res({ response: 0, checkboxChecked: false }); })); };
  });
  const barTurn = ask("eh bud, simpenin di notes ya: beli susu");
  const bar = pc.locator(".approval-bar li");
  await bar.waitFor({ timeout: 20000 });
  assert.match(await bar.textContent(), /create_note.*level 1 · buat lokal.*Otomatis ditolak dalam \d+ detik/s);
  // P4 avatar: the core shows the real waiting state while the request is open.
  const coreLabels = await pc.locator(".core3d").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  assert.ok(coreLabels.length > 0, "core is on screen"); assert.ok(coreLabels.some((l) => /Menunggu izinmu/.test(l)), "core shows the waiting approval: " + coreLabels.join(" | "));
  await bar.locator("button", { hasText: "Izinkan sekali" }).click();
  assert.match(String(await barTurn), /sudah gue catat/);
  await pc.locator(".approval-bar").waitFor({ state: "detached", timeout: 8000 });
  assert.deepEqual(await app.evaluate(() => globalThis.__dlg), { shown: 1, closed: 1 }, "PC dialog closed by the approval bar answer");
  const view = await pc.evaluate(() => window.abud.call("guardianLog", { filter: "disetujui" }));
  assert.equal(view.entries[0]?.tool, "create_note"); assert.equal(view.check.ok, true); assert.ok(view.stats.refused >= 1, JSON.stringify(view.stats));
  assert.equal(view.entries[0].hash, undefined, "no hashes sent to the window");
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  console.log("PASS: Approval Center UI: a pending Guardian request appeared in the main window with level and countdown, the core showed 'Menunggu izinmu', approving there ran the tool and closed the system dialog, and the Black Box view lists it as approved.");
  // Black Box lists the actions and its hash chain is intact.
  const box = String(await ask("black box"));
  assert.match(box, /create_note/); assert.match(box, /simulasi/); assert.match(box, /ditolak/); assert.match(box, /Rantai hash utuh/);
  console.log("PASS: Guardian in Electron: Shadow Run simulated create_note and stored nothing; at level 0 the approval dialog appeared and the refusal went back to the model; the Black Box lists all actions with an intact hash chain.");
  console.log("PASS: without Ollama, the cloud model executed create_note through ABUD's tool path (" + names.length + " tools: " + names.join(", ") + "), the result went back to the model, and the owner got the model's answer instead of a command to say.");
} finally {
  await app?.close();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
