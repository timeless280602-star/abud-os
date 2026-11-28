import { _electron as electron } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
// ABUD Home high-risk path in the real app: owner PIN modal gates unlocking the simulated door.
const root = mkdtempSync(join(tmpdir(), "abud-home-pin-"));
let app;
try {
  app = await electron.launch({ args: [".", "--no-sandbox", "--ozone-platform=headless", "--disable-gpu"], env: { ...process.env, ABUD_TEST_DATA: root } });
  const pc = await app.firstWindow();
  await pc.setViewportSize({ width: 1300, height: 860 });
  await pc.waitForFunction(() => !!window.abud);
  await app.evaluate(({ safeStorage }) => { safeStorage.isEncryptionAvailable = () => true; safeStorage.getSelectedStorageBackend = () => "test-vault"; safeStorage.encryptString = (s) => Buffer.from("TEST:" + s); safeStorage.decryptString = (b) => b.toString().slice(5); });
  await pc.evaluate(() => window.abud.call("homeSimulator", true));
  const lock = () => pc.evaluate(async () => (await window.abud.call("homeStatus")).devices.find((d) => d.id === "sim:lock.depan").state.locked);
  // Without a PIN configured, unlocking is refused (dialog stubbed to OK).
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false }); });
  const r0 = await pc.evaluate(() => window.abud.call("homeAct", { deviceId: "sim:lock.depan", action: "unlock" }));
  assert.match(r0.text, /PIN/);
  assert.equal(await lock(), true);
  await pc.evaluate(() => window.abud.call("ownerPinSet", { pin: "482913" }));
  // Wrong PIN through the real modal.
  let act = pc.evaluate(() => window.abud.call("homeAct", { deviceId: "sim:lock.depan", action: "unlock" }));
  await pc.locator(".reauth-card").waitFor();
  if (process.env.ABUD_SHOT) await pc.screenshot({ path: process.env.ABUD_SHOT });
  await pc.locator(".reauth-card input").fill("000001");
  await pc.locator(".reauth-card button", { hasText: "Verifikasi" }).click();
  assert.match((await act).text, /✗/);
  assert.equal(await lock(), true);
  // Correct PIN.
  act = pc.evaluate(() => window.abud.call("homeAct", { deviceId: "sim:lock.depan", action: "unlock" }));
  await pc.locator(".reauth-card").waitFor();
  await pc.locator(".reauth-card input").fill("482913");
  await pc.locator(".reauth-card button", { hasText: "Verifikasi" }).click();
  const r2 = await act;
  assert.doesNotMatch(r2.text, /✗/, r2.text);
  assert.equal(await lock(), false);
  console.log("PASS: owner PIN modal gates unlocking in the real app (no PIN → refused, wrong PIN → refused, correct PIN → unlocked). Labelled simulator, not a real lock.");
  // D4-23-007: the owner's tariff turns simulator power readings into a labelled rupiah estimate.
  const energy = await pc.evaluate(async () => {
    const s = await window.abud.call("snapshot");
    await window.abud.call("saveSettings", { preferences: { ...s.preferences, electricityTariff: 1444.7 } });
    const st = await window.abud.call("homeStatus");
    const id = await window.abud.call("newChat");
    return { cost: st.energyCost, totalW: st.energy.totalW, text: await window.abud.call("chat", { chatId: id, text: "berapa pemakaian listrik rumah sekarang?" }) };
  });
  assert.ok(energy.cost && energy.cost.perHourNow === Math.round(energy.totalW / 1000 * 1444.7), JSON.stringify(energy.cost));
  assert.match(energy.text, /SIMULASI/);
  assert.match(energy.text, /tarif yang kamu isi \(Rp1\.444,7\/kWh\)/);
  console.log("PASS: electricity tariff: simulator power readings shown as a rupiah estimate from the owner's tariff (labelled simulation).");
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true });
}
