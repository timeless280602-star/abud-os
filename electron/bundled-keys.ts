// Private full-installer builds can carry the owner's API keys so a fresh install works without typing them.
// CI writes dist-electron/bundled-keys.dat from repository secrets (scripts/bundle-keys.mjs); the file is never
// committed and public builds have none. On start, ABUD moves each key into the OS vault only when that slot is
// still empty, so a key typed in Settings always wins. The encoding only hides the keys from a casual look:
// anyone holding the installer can recover them, which is why those installers ship password-protected.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const KEY_SLOTS = ["groq", "fish", "jan", "web", "gemini", "router", "abudServer"] as const;
export type KeySlot = (typeof KEY_SLOTS)[number];
export interface KeyBundle {
  v: 1;
  id: string;
  keys: Partial<Record<KeySlot, string>>;
  prefs: { routerBaseUrl?: string; routerModel?: string; voiceId?: string; abudServerUrl?: string };
}
const MAGIC = "ABUDKEY1";
const mask = (b: Buffer, salt: Buffer) => Buffer.from(b.map((x, i) => x ^ salt[i % salt.length] ^ (i * 31 + 7) & 0xff));

export function encodeBundle(bundle: KeyBundle, salt: Buffer): Buffer {
  return Buffer.concat([Buffer.from(MAGIC), Buffer.from([salt.length]), salt, mask(Buffer.from(JSON.stringify(bundle)), salt)]);
}

export function decodeBundle(raw: Buffer): KeyBundle | null {
  try {
    if (raw.subarray(0, MAGIC.length).toString() !== MAGIC) return null;
    const n = raw[MAGIC.length], salt = raw.subarray(MAGIC.length + 1, MAGIC.length + 1 + n);
    if (!n || salt.length !== n) return null;
    const b = JSON.parse(mask(raw.subarray(MAGIC.length + 1 + n), salt).toString("utf8"));
    if (b?.v !== 1 || typeof b.id !== "string" || typeof b.keys !== "object" || !b.keys) return null;
    const keys: KeyBundle["keys"] = {};
    for (const slot of KEY_SLOTS) {
      const k = b.keys[slot];
      if (typeof k === "string" && k.trim() && k.length <= 512) keys[slot] = k.trim();
    }
    const prefs: KeyBundle["prefs"] = {};
    for (const name of ["routerBaseUrl", "routerModel", "voiceId", "abudServerUrl"] as const) {
      const v = b.prefs?.[name];
      if (typeof v === "string" && v.trim() && v.length <= 300) prefs[name] = v.trim();
    }
    return { v: 1, id: b.id.slice(0, 80), keys, prefs };
  } catch {
    return null;
  }
}

/** Minimal view of Store that this needs, so the logic is testable without Electron. */
export interface KeyStore {
  data: { keys: Partial<Record<KeySlot, string>>; preferences: Record<string, unknown> & { [k: string]: any } };
  secure(): boolean;
  settings(p: any, groq?: string, fish?: string, jan?: string, web?: string, gemini?: string, router?: string, abudServer?: string): void;
}

export interface ApplyResult { imported: KeySlot[]; skipped: KeySlot[]; prefsApplied: boolean; reason?: string }

/**
 * Fills empty key slots from the bundle. Preferences that switch the keyed services on are set only the first
 * time a given bundle is seen (marker file), so turning a service off later in Settings sticks.
 */
export function applyBundledKeys(store: KeyStore, bundleFile: string, markerFile: string): ApplyResult {
  const none: ApplyResult = { imported: [], skipped: [], prefsApplied: false };
  if (!existsSync(bundleFile)) return { ...none, reason: "no-bundle" };
  const bundle = decodeBundle(readFileSync(bundleFile));
  if (!bundle) return { ...none, reason: "unreadable" };
  if (!store.secure()) return { ...none, skipped: Object.keys(bundle.keys) as KeySlot[], reason: "vault-unavailable" };
  const imported: KeySlot[] = [], skipped: KeySlot[] = [];
  const fill: Partial<Record<KeySlot, string>> = {};
  for (const slot of KEY_SLOTS) {
    const k = bundle.keys[slot];
    if (!k) continue;
    if (store.data.keys[slot]) skipped.push(slot);
    else { fill[slot] = k; imported.push(slot); }
  }
  let seen = "";
  try { seen = JSON.parse(readFileSync(markerFile, "utf8")).id || ""; } catch { /* first run */ }
  const firstTime = seen !== bundle.id;
  const p = { ...store.data.preferences };
  if (firstTime) {
    const has = (s: KeySlot) => !!bundle.keys[s];
    if (has("groq")) Object.assign(p, { groqFreeChat: true, groqFreeStt: true });
    if (has("router")) {
      p.routerEnabled = true;
      if (bundle.prefs.routerBaseUrl) p.routerBaseUrl = bundle.prefs.routerBaseUrl;
      if (bundle.prefs.routerModel) p.routerModel = bundle.prefs.routerModel;
    }
    if (has("fish") && bundle.prefs.voiceId && !String(p.voiceId || "").trim()) p.voiceId = bundle.prefs.voiceId;
    if (has("abudServer") && bundle.prefs.abudServerUrl) Object.assign(p, { abudServerEnabled: true, abudServerUrl: bundle.prefs.abudServerUrl });
  }
  if (!imported.length && !firstTime) return { imported, skipped, prefsApplied: false };
  store.settings(p, fill.groq, fill.fish, fill.jan, fill.web, fill.gemini, fill.router, fill.abudServer);
  if (firstTime) writeFileSync(markerFile, JSON.stringify({ id: bundle.id, at: new Date().toISOString(), imported }), { mode: 0o600 });
  return { imported, skipped, prefsApplied: firstTime };
}
