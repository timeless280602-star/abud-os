import { it, expect, vi, afterEach } from "vitest";
import { transcribe } from "../electron/providers";
import { Store } from "../electron/store";
import { defaults } from "../shared/contracts";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
afterEach(() => vi.unstubAllGlobals());
it.each(["auto", "id", "en", "ar"] as const)(
  "uses %s transcription language without translating",
  async (language) => {
    let form: FormData;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url, init) => {
        form = init.body;
        return Response.json({ text: "مرحبا" });
      }),
    );
    expect(
      await transcribe(
        "fixture",
        "whisper-large-v3",
        new Uint8Array(100),
        "audio/wav",
        new AbortController().signal,
        "ABUD",
        language,
      ),
    ).toBe("مرحبا");
    expect(form!.get("language")).toBe(language === "auto" ? null : language);
  },
);
it("preserves voice settings and persists editable preferences across restart", () => {
  const root = mkdtempSync(join(tmpdir(), "abud-memory-"));
  const vault = {
    available: () => true,
    encrypt: (x: string) => Buffer.from(x),
    decrypt: (x: Buffer) => x.toString(),
  };
  try {
    const store = new Store(root, vault);
    store.settings(
      {
        ...defaults,
        fishModel: "drama-3",
        voiceId: "612b878b113047d9a770c069c8b4fdfe",
        nickname: "Bara",
        conversationStyle: "formal",
        responseLength: "detailed",
      },
      "fixture",
    );
    const restored = new Store(root, vault);
    expect(restored.data.preferences.nickname).toBe("Bara");
    expect(restored.data.preferences.fishModel).toBe("drama-3");
    expect(restored.key("groq")).toBe("fixture");
    restored.settings({ ...restored.data.preferences, nickname: "" });
    expect(new Store(root, vault).data.preferences.nickname).toBe("");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
it("migrates v0.2 exact vocabulary default without resetting custom vocabulary or voice", () => {
  const root = mkdtempSync(join(tmpdir(), "abud-v2-"));
  const vault = {
    available: () => false,
    encrypt: () => Buffer.alloc(0),
    decrypt: () => "",
  };
  try {
    const store = new Store(root, vault);
    const data = JSON.parse(JSON.stringify(store.data));
    delete data.preferences.sttLanguage;
    data.preferences.fishModel = "drama-3";
    writeFileSync(join(root, "abud-data.json"), JSON.stringify(data));
    expect(new Store(root, vault).data.preferences.sttVocabulary).toBe(
      "ABUD, Bos Bara, Notepad, Discord, YouTube",
    );
    data.preferences.sttVocabulary = "Custom العربية";
    writeFileSync(join(root, "abud-data.json"), JSON.stringify(data));
    expect(new Store(root, vault).data.preferences.sttVocabulary).toBe(
      "Custom العربية",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
