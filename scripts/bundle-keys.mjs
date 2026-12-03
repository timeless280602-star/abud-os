// Writes dist-electron/bundled-keys.dat from ABUD_KEY_* environment variables (CI secrets) for a private full
// installer. Prints slot names only, never values. Same format as electron/bundled-keys.ts (tests cross-check).
import { writeFileSync, appendFileSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
const out = process.argv[2] || "dist-electron/bundled-keys.dat";
const env = process.env;
const pick = (name) => (env[name] || "").trim();
const keys = {};
for (const [slot, name] of [["groq", "ABUD_KEY_GROQ"], ["router", "ABUD_KEY_ROUTER"], ["fish", "ABUD_KEY_FISH"], ["gemini", "ABUD_KEY_GEMINI"],
  ["web", "ABUD_KEY_WEB"], ["jan", "ABUD_KEY_JAN"], ["abudServer", "ABUD_KEY_ABUD_SERVER"]]) if (pick(name)) keys[slot] = pick(name);
const prefs = {};
for (const [pref, name] of [["routerBaseUrl", "ABUD_ROUTER_URL"], ["routerModel", "ABUD_ROUTER_MODEL"], ["voiceId", "ABUD_FISH_VOICE_ID"], ["abudServerUrl", "ABUD_SERVER_URL"]])
  if (pick(name)) prefs[pref] = pick(name);
const slots = Object.keys(keys);
if (!slots.length) {
  rmSync(out, { force: true });
  console.log("Tidak ada API key di secrets: installer dibuat tanpa key bawaan.");
} else {
  const salt = randomBytes(24);
  const body = Buffer.from(JSON.stringify({ v: 1, id: pick("ABUD_BUNDLE_ID") || randomBytes(8).toString("hex"), keys, prefs }));
  const masked = Buffer.from(body.map((x, i) => x ^ salt[i % salt.length] ^ ((i * 31 + 7) & 0xff)));
  writeFileSync(out, Buffer.concat([Buffer.from("ABUDKEY1"), Buffer.from([salt.length]), salt, masked]));
  console.log("Key bawaan: " + slots.join(", ") + (Object.keys(prefs).length ? " · pengaturan: " + Object.keys(prefs).join(", ") : ""));
}
if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `has_keys=${slots.length ? "true" : "false"}\nslots=${slots.join(",")}\n`);
