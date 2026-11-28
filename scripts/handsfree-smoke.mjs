import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const barge = process.env.ABUD_TEST_BARGE === "1";
const root = mkdtempSync(join(tmpdir(), "abud-handsfree-"));
let app;
try {
  app = await electron.launch({
    args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"],
    env: { ...process.env, ABUD_TEST_DATA: root },
  });
  const page = await app.firstWindow();
  await page.waitForFunction(() => !!window.abud);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log("Renderer:", m.text());
  });
  await app.evaluate(({ safeStorage, dialog }, barge) => {
    // Free-tier consent dialogs are answered by the fixture; no real account is contacted.
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "test-vault";
    safeStorage.encryptString = (s) => Buffer.from("TEST:" + s);
    safeStorage.decryptString = (b) => b.toString().slice(5);
    globalThis.__calls = { tts: 0, stt: 0, chat: 0 };
    globalThis.fetch = async (url, init) => {
      if (url.endsWith("/tts")) {
        globalThis.__calls.tts++;
        const size = barge ? 160000 : 3200;
        const b = new ArrayBuffer(44 + size);
        const v = new DataView(b);
        const str = (i, s) =>
          [...s].forEach((c, n) => v.setUint8(i + n, c.charCodeAt(0)));
        str(0, "RIFF");
        v.setUint32(4, 36 + size, true);
        str(8, "WAVE");
        str(12, "fmt ");
        v.setUint32(16, 16, true);
        v.setUint16(20, 1, true);
        v.setUint16(22, 1, true);
        v.setUint32(24, 16000, true);
        v.setUint32(28, 32000, true);
        v.setUint16(32, 2, true);
        v.setUint16(34, 16, true);
        str(36, "data");
        v.setUint32(40, size, true);
        return new Response(b);
      }
      if (url.endsWith("/transcriptions")) {
        globalThis.__calls.stt++;
        if (init.body.get("file").type !== "audio/wav")
          throw Error("Wrong format");
        return Response.json({
          text: "Halo Bud, apa kabar?",
          segments: [{ no_speech_prob: 0.01, avg_logprob: -0.1 }],
        });
      }
      globalThis.__calls.chat++;
      return new Response(
        "data: " +
          JSON.stringify({
            choices: [
              {
                delta: {
                  content: "Gue siap, Bos. Lo lagi pengin ngobrol apa?",
                },
              },
            ],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    };
  }, barge);
  await page.evaluate(async (barge) => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: {
        ...s.preferences,
        voiceId: "fixture",
        hotkey: "",
        handsFreeOnStart: true,
        greetOnStart: true,
        autoRead: true,
        bargeIn: barge,
        localTts: false,
        localStt: false,
        localFallback: false,
        chatProvider: "groq",
        groqFreeStt: true,
        groqFreeChat: true,
        fishFreeVoice: true,
      },
      groqKey: "fixture",
      fishKey: "fixture",
    });
  }, barge);
  await page.addInitScript((barge) => {
    window.__captures = 0;
    window.__openMics = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      const index = ++window.__captures;
      const c = new AudioContext();
      await c.resume();
      const oscillator = c.createOscillator();
      const gain = c.createGain();
      gain.gain.value = 0;
      oscillator.frequency.value = 300;
      const dest = c.createMediaStreamDestination();
      oscillator.connect(gain);
      gain.connect(dest);
      oscillator.start();
      window.__openMics++;
      const track = dest.stream.getAudioTracks()[0];
      const stop = track.stop.bind(track);
      let stopped = false;
      track.stop = () => {
        if (stopped) return;
        stopped = true;
        stop();
        window.__openMics--;
        oscillator.stop();
        void c.close();
      };
      if (index === 1 || (barge && index === 2)) {
        setTimeout(() => {
          if (!stopped) gain.gain.value = 0.12;
        }, 250);
        setTimeout(() => {
          if (!stopped) gain.gain.value = 0;
        }, 1250);
      }
      return dest.stream;
    };
  }, barge);
  await page.reload();
  await page
    .getByRole("button", { name: "Berhenti dengarkan", exact: true })
    .waitFor({ timeout: 15000 });
  await page
    .getByLabel("Percakapan di halaman awal")
    .getByText("Gue siap, Bos. Lo lagi pengin ngobrol apa?")
    .waitFor({ timeout: 20000 });
  await page.waitForFunction(
    (barge) => window.__captures >= (barge ? 4 : 2) && window.__openMics === 1,
    barge,
    { timeout: 20000 },
  );
  assert.equal(await page.locator("h1").textContent(), "Command center");
  let latency = "";
  if (barge) {
    // The renderer measures speech onset -> playback stop; synthetic mic, so this is software-side only.
    latency = (await page.getByText(/Barge-in p50 \d+ ms/).first().textContent({ timeout: 5000 })) ?? "";
    const ms = Number(/p50 (\d+)/.exec(latency)?.[1]);
    assert.ok(Number.isFinite(ms) && ms < 500, "barge-in latency " + latency);
  }
  const calls = await app.evaluate(() => globalThis.__calls);
  assert.equal(calls.stt, barge ? 2 : 1);
  assert.equal(calls.chat, barge ? 2 : 1);
  assert.equal(calls.tts, barge ? 3 : 2);
  await page
    .getByRole("button", { name: "Berhenti dengarkan", exact: true })
    .click();
  await page.waitForFunction(() => window.__openMics === 0);
  const captures = await page.evaluate(() => window.__captures);
  await page.waitForTimeout(1300);
  assert.equal(await page.evaluate(() => window.__captures), captures);
  await page
    .getByRole("button", { name: "Mulai ngobrol", exact: true })
    .click();
  await page.waitForFunction(() => window.__openMics === 1);
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await page.waitForFunction(() => window.__openMics === 0);
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(
    (barge ? "BARGE-IN ENABLED: " : "") +
      (latency ? latency + " (synthetic mic, software-side): " : "") +
      "PASS: startup greeting, real AudioWorklet + synthetic microphone, WAV STT, home chat + TTS, automatic re-listen, stop releases device, Settings pauses capture. No live API or hardware used.",
  );
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
