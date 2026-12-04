import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { decodeBundle, encodeBundle, applyBundledKeys, type KeyStore } from "../electron/bundled-keys";

function fakeStore(keys: Record<string, string> = {}, secure = true) {
  const s: KeyStore & { calls: any[] } = {
    calls: [],
    data: { keys: { ...keys }, preferences: { groqFreeChat: false, groqFreeStt: false, routerEnabled: false, routerBaseUrl: "http://127.0.0.1:20128/v1", voiceId: "" } },
    secure: () => secure,
    settings(p, groq, fish, jan, web, gemini, router, abudServer) {
      this.calls.push({ groq, fish, router });
      this.data.preferences = p;
      for (const [k, v] of Object.entries({ groq, fish, jan, web, gemini, router, abudServer })) if (v) (this.data.keys as any)[k] = "enc:" + v;
    },
  };
  return s;
}

describe("bundled installer keys", () => {
  it("script output decodes in the app (same format)", () => {
    const dir = mkdtempSync(join(tmpdir(), "abud-keys-")), out = join(dir, "k.dat");
    execFileSync(process.execPath, ["scripts/bundle-keys.mjs", out], { env: { ...process.env, GITHUB_OUTPUT: "", ABUD_KEY_GROQ: "gsk_test123", ABUD_KEY_ROUTER: "r-1", ABUD_ROUTER_URL: "http://192.168.1.5:20128/v1", ABUD_BUNDLE_ID: "run-1" } });
    const raw = readFileSync(out);
    expect(raw.toString("latin1")).not.toContain("gsk_test123");
    expect(decodeBundle(raw)).toEqual({ v: 1, id: "run-1", keys: { groq: "gsk_test123", router: "r-1" }, prefs: { routerBaseUrl: "http://192.168.1.5:20128/v1" } });
  });
  it("no secrets → no file", () => {
    const dir = mkdtempSync(join(tmpdir(), "abud-keys-")), out = join(dir, "k.dat");
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("ABUD_KEY_")));
    execFileSync(process.execPath, ["scripts/bundle-keys.mjs", out], { env: { ...env, GITHUB_OUTPUT: "" } });
    expect(existsSync(out)).toBe(false);
  });
  it("rejects garbage", () => {
    expect(decodeBundle(Buffer.from("hello"))).toBeNull();
    expect(decodeBundle(Buffer.from("ABUDKEY1\u0003abcxyz"))).toBeNull();
  });
  it("fills only empty slots, switches services on once, keeps user choices later", () => {
    const dir = mkdtempSync(join(tmpdir(), "abud-keys-")), file = join(dir, "k.dat"), marker = join(dir, "m.json");
    require("node:fs").writeFileSync(file, encodeBundle({ v: 1, id: "b1", keys: { groq: "g", router: "r", fish: "f" }, prefs: { voiceId: "v1", routerModel: "Combo" } }, Buffer.from("salt-salt")));
    const s = fakeStore({ router: "user-typed" });
    const r = applyBundledKeys(s, file, marker);
    expect(r).toEqual({ imported: ["groq", "fish"], skipped: ["router"], prefsApplied: true });
    expect(s.data.keys.router).toBe("user-typed");
    expect(s.data.preferences).toMatchObject({ groqFreeChat: true, groqFreeStt: true, routerEnabled: true, routerModel: "Combo", voiceId: "v1" });
    // User turns Groq chat off; a restart must not switch it back on.
    s.data.preferences.groqFreeChat = false;
    const again = applyBundledKeys(s, file, marker);
    expect(again.prefsApplied).toBe(false);
    expect(s.data.preferences.groqFreeChat).toBe(false);
    expect(s.calls.length).toBe(1);
  });
  it("does nothing without a vault or a bundle", () => {
    const dir = mkdtempSync(join(tmpdir(), "abud-keys-")), file = join(dir, "k.dat");
    expect(applyBundledKeys(fakeStore(), file, join(dir, "m")).reason).toBe("no-bundle");
    require("node:fs").writeFileSync(file, encodeBundle({ v: 1, id: "b", keys: { groq: "g" }, prefs: {} }, Buffer.from("s")));
    const s = fakeStore({}, false);
    expect(applyBundledKeys(s, file, join(dir, "m")).reason).toBe("vault-unavailable");
    expect(s.calls.length).toBe(0);
  });
});
