import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "abud-phone-ui-"));
let app;
try {
  app = await electron.launch({
    args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"],
    env: { ...process.env, ABUD_TEST_DATA: root },
  });
  const pc = await app.firstWindow();
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ safeStorage }) => {
    process.getBuiltinModule("os").networkInterfaces = () => ({
      fixture: [{ family: "IPv4", internal: false, address: "192.168.1.8" }],
    });
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "test-vault";
    safeStorage.encryptString = (s) => Buffer.from("TEST:" + s);
    safeStorage.decryptString = (b) => b.toString().slice(5);
    globalThis.__phoneCalls = { stt: 0, chat: 0 };
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("/api/tags")) return Response.json({ models: [{ name: "qwen3:4b", size: 2.5e9, digest: "a".repeat(64), details: { parameter_size: "4B" } }] });
      if (url.endsWith("/transcriptions")) {
        globalThis.__phoneCalls.stt++;
        return Response.json({
          text: "Halo dari iPhone",
          segments: [{ no_speech_prob: 0.01, avg_logprob: -0.1 }],
        });
      }
      globalThis.__phoneCalls.chat++;
      return new Response(
        "data: " +
          JSON.stringify({
            choices: [{ delta: { content: "Terhubung ke ABUD di PC." } }],
          }) +
          "\n\ndata: [DONE]\n\n",
      );
    };
  });
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); });
  await pc.evaluate(async () => {
    await window.abud.call("stop");
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", {
      preferences: {
        ...s.preferences,
        handsFreeOnStart: false,
        greetOnStart: false,
        hotkey: "",
        autoRead: false,
        localTts: false,
        localStt: false,
        localFallback: true,
        groqFreeStt: true,
        ollamaModel: "qwen3:4b",
      },
      groqKey: "fixture",
    });
  });
  await pc.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await pc.getByRole("button", { name: /^Mobile/ }).first().click();
  await pc
    .getByRole("button", { name: "Aktifkan pairing HP", exact: true })
    .click();
  await pc
    .getByRole("button", { name: "Matikan pairing & cabut akses", exact: true })
    .waitFor();
  const pairing = await pc.evaluate(() => window.abud.call("phoneStatus"));
  assert.equal(pairing.enabled, true);
  const windowEvent = app.waitForEvent("window");
  await app.evaluate(async ({ BrowserWindow, session }) => {
    const s = session.fromPartition("phone-test");
    s.setCertificateVerifyProc((req, cb) =>
      cb(req.hostname === "127.0.0.1" ? 0 : -3),
    );
    globalThis.__phoneWindow = new BrowserWindow({
      width: 390,
      height: 844,
      show: true,
      webPreferences: {
        partition: "phone-test",
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        autoplayPolicy: "no-user-gesture-required",
      },
    });
    await globalThis.__phoneWindow.loadURL("https://127.0.0.1:3210");
  });
  const mobile = await windowEvent;
  await mobile.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  mobile.on("pageerror", (e) => errors.push(e.message));
  await mobile.locator("#token").fill(pairing.token);
  await mobile.locator("#connect").click();
  await mobile.locator("#controls").waitFor();
  await mobile.locator("#more > summary").click();
  await mobile.locator("#read").uncheck();
  await mobile.locator("#text").fill("Halo lewat teks");
  await mobile.locator("#form button.send").click();
  await mobile
    .locator("#messages").getByText("Terhubung ke ABUD di PC.", { exact: true })
    .waitFor();
  await mobile.evaluate(() => {
    window.__openMics = 0;
    let captures = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      const index = ++captures,
        c = new AudioContext();
      await c.resume();
      const o = c.createOscillator(),
        g = c.createGain(),
        d = c.createMediaStreamDestination();
      g.gain.value = 0;
      o.connect(g);
      g.connect(d);
      o.start();
      window.__openMics++;
      const track = d.stream.getAudioTracks()[0],
        stop = track.stop.bind(track);
      let ended = false;
      track.stop = () => {
        if (ended) return;
        ended = true;
        stop();
        window.__openMics--;
        o.stop();
        void c.close();
      };
      if (index === 1) {
        setTimeout(() => {
          if (!ended) g.gain.value = 0.12;
        }, 250);
        setTimeout(() => {
          if (!ended) g.gain.value = 0;
        }, 1200);
      }
      return d.stream;
    };
  });
  await mobile.locator("#listen").click();
  await mobile
    .locator("#messages .message.user").getByText("Halo dari iPhone", { exact: true })
    .waitFor({ timeout: 15000 });
  await mobile.waitForFunction(
    () => document.getElementById("status").textContent === "Mendengarkan…",
  );
  await mobile.locator("#stop").click();
  await mobile.waitForFunction(() => window.__openMics === 0);
  const counted = await app.evaluate(() => globalThis.__phoneCalls);
  // stt is exact; "chat" also counts local-runtime probes now that phone chat runs on the local model.
  assert.equal(counted.stt, 1);
  assert.ok(counted.chat >= 2, JSON.stringify(counted));
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
  );
  await pc
    .getByRole("button", { name: "Matikan pairing & cabut akses", exact: true })
    .click();
  assert.equal(
    (await pc.evaluate(() => window.abud.call("phoneStatus"))).enabled,
    false,
  );
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(
    "PASS: actual HTTPS companion + desktop IPC, pairing UI, text, synthetic voice via AudioWorklet, automatic re-listen, stop releases mic, mobile 390px layout, revocation. Mocked cloud and browser certificate exception; not physical iOS.",
  );
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
