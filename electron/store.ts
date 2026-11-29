import { freePreferences } from "./free-policy";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import {
  defaults,
  preferencesSchema,
  type Preferences,
  type Conversation,
  type Note,
  type Activity,
} from "../shared/contracts";
export interface Vault {
  available(): boolean;
  encrypt(s: string): Buffer;
  decrypt(b: Buffer): string;
}
interface Data {
  version: 1;
  preferences: Preferences;
  keys: { groq?: string; fish?: string; jan?: string; web?: string; gemini?: string; router?: string; abudServer?: string };
  conversations: Conversation[];
  notes: Note[];
  activity: Activity[];
  folders: { id: string; label: string; path: string }[];
}
export class Store {
  data: Data;
  private file: string;
  constructor(
    root: string,
    private vault: Vault,
  ) {
    mkdirSync(root, { recursive: true });
    this.file = join(root, "abud-data.json");
    this.data = {
      version: 1,
      preferences: freePreferences(defaults),
      keys: {},
      conversations: [],
      notes: [],
      activity: [],
      folders: [],
    };
    if (existsSync(this.file)) {
      try {
        const raw = JSON.parse(readFileSync(this.file, "utf8"));
        if (
          raw.version !== 1 ||
          !Array.isArray(raw.conversations) ||
          !Array.isArray(raw.notes) ||
          !Array.isArray(raw.activity) ||
          !Array.isArray(raw.folders) ||
          !raw.keys
        )
          throw Error();
        // Migrate the previous default to the more accurate STT model once.
        if (raw.preferences.handsFreeOnStart === undefined)
          raw.preferences.sttModel = "whisper-large-v3";
        if (
          raw.preferences.sttLanguage === undefined &&
          raw.preferences.sttVocabulary === defaults.sttVocabulary
        )
          raw.preferences.sttVocabulary =
            "ABUD, Bos Bara, Notepad, Discord, YouTube";
        this.data = {
          ...raw,
          preferences: freePreferences(preferencesSchema.parse(raw.preferences)),
        };
      } catch {
        throw Error(
          "Data lokal tidak dapat dibaca. Cadangkan abud-data.json sebelum pemulihan; file tidak ditimpa.",
        );
      }
    }
  }
  save() {
    const tmp = this.file + ".tmp";
    writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
  secure() {
    return this.vault.available();
  }
  key(provider: "groq" | "fish" | "jan" | "web" | "gemini" | "router" | "abudServer") {
    const k = this.data.keys[provider];
    if (!k) return "";
    try {
      return this.vault.decrypt(Buffer.from(k, "base64"));
    } catch {
      throw Error("Kredensial tidak dapat dibuka. Masukkan ulang di Settings.");
    }
  }
  settings(
    p: Preferences,
    groqKey?: string,
    fishKey?: string,
    janKey?: string,
    webKey?: string,
    geminiKey?: string,
    routerKey?: string,
    abudServerKey?: string,
  ) {
    const keys = { ...this.data.keys };
    for (const [name, value] of [
      ["groq", groqKey],
      ["fish", fishKey],
      ["jan", janKey],
      ["web", webKey],
      ["gemini", geminiKey],
      ["router", routerKey],
      ["abudServer", abudServerKey],
    ] as const) {
      if (value === undefined || value === "") continue;
      if (!this.secure())
        throw Error(
          "Penyimpanan rahasia OS tidak tersedia. API key tidak disimpan.",
        );
      keys[name] = this.vault.encrypt(value).toString("base64");
    }
    this.data.preferences = freePreferences(preferencesSchema.parse(p));
    this.data.keys = keys;
    this.save();
  }
  clearKeys() {
    this.data.keys = {};
    this.save();
  }
  newChat() {
    const c: Conversation = {
      id: randomUUID(),
      title: "Percakapan baru",
      messages: [],
      updated: new Date().toISOString(),
    };
    this.data.conversations.unshift(c);
    this.save();
    return c.id;
  }
  chat(id: string) {
    const c = this.data.conversations.find((c) => c.id === id);
    if (!c) throw Error("Percakapan tidak ditemukan");
    return c;
  }
  note(title: string, body: string) {
    const n: Note = {
      id: randomUUID(),
      title,
      body,
      at: new Date().toISOString(),
    };
    this.data.notes.unshift(n);
    this.save();
    return n;
  }
  undoCreatedNote(expected: Note) {
    const found=this.data.notes.find(n=>n.id===expected.id);
    if(!found||found.title!==expected.title||found.body!==expected.body||found.at!==expected.at)return false;
    const before=this.data.notes;
    this.data.notes=before.filter(n=>n.id!==expected.id);
    try{this.save();}catch(e){this.data.notes=before;throw e;}
    return true;
  }
  log(label: string, status: Activity["status"], detail: string) {
    this.data.activity.unshift({
      id: randomUUID(),
      at: new Date().toISOString(),
      label,
      status,
      detail,
    });
    this.data.activity = this.data.activity.slice(0, 200);
    this.save();
  }
  snapshot(hotkeyError = "") {
    const { keys, folders, ...data } = this.data;
    return {
      ...data,
      folders: folders.map(({ id, label }) => ({ id, label })),
      hasGroqKey: !!keys.groq,
      hasRouterKey: !!keys.router,
      hasAbudServerKey: !!keys.abudServer,
      hasJanKey: !!keys.jan,
      hasGeminiKey: !!keys.gemini,
      hasWebKey: !!keys.web,
      hasFishKey: !!keys.fish,
      secureStorage: this.secure(),
      hotkeyError,
    };
  }
}
