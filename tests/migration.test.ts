import { it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../electron/store";
import { defaults } from "../shared/contracts";
it("migrates v0.1 preferences without losing keys, notes, or history", () => {
  const root = mkdtempSync(join(tmpdir(), "abud-migrate-"));
  try {
    const {
      handsFreeOnStart,
      greetOnStart,
      voiceThreshold,
      silenceMs,
      sttVocabulary,
      ...old
    } = defaults;
    const data = {
      version: 1,
      preferences: { ...old, sttModel: "whisper-large-v3-turbo" },
      keys: { groq: "ZW5jcnlwdGVk" },
      notes: [{ id: "note", title: "Keep", body: "Keep", at: "" }],
      conversations: [{ id: "chat", title: "Keep", messages: [], updated: "" }],
      activity: [],
      folders: [],
    };
    writeFileSync(join(root, "abud-data.json"), JSON.stringify(data));
    const store = new Store(root, {
      available: () => true,
      encrypt: (s) => Buffer.from(s),
      decrypt: () => "fixture",
    });
    expect(store.data.preferences.sttModel).toBe("whisper-large-v3");
    expect(store.data.preferences.handsFreeOnStart).toBe(true);
    expect(store.data.keys).toEqual(data.keys);
    expect(store.data.notes).toEqual(data.notes);
    expect(store.data.conversations).toEqual(data.conversations);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
