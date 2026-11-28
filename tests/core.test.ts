import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../electron/store";
import { defaults, ipcSchemas } from "../shared/contracts";
import { safeUrl, validateAction, boundedContext } from "../electron/actions";
import {
  ProviderError,
  request,
  sse,
  completion,
  transcribe,
  synthesize,
} from "../electron/providers";
import { speechChunks } from "../src/audio";
describe("boundary validation", () => {
  it.each([
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html,test",
    "https://user:pass@example.com",
    "https://example.com\n",
  ])("rejects unsafe URL %s", (url) =>
    expect(safeUrl.safeParse(url).success).toBe(false),
  );
  it("allows regular web URLs", () =>
    expect(safeUrl.parse("https://example.com/a?q=1")).toBeTruthy());
  it("rejects arbitrary commands, prototype keys and extra args", () => {
    for (const n of [
      "exec",
      "shutdown",
      "delete_file",
      "__proto__",
      "constructor",
    ])
      expect(() => validateAction(n, {})).toThrow();
    expect(() =>
      validateAction("open_app", { app: "notepad", command: "whoami" }),
    ).toThrow();
    expect(() => validateAction("open_app", { app: "cmd" })).toThrow();
  });
  it("accepts allowed actions", () => {
    expect(validateAction("open_app", { app: "calculator" })).toEqual({
      app: "calculator",
    });
    expect(validateAction("current_time", {})).toEqual({});
  });
  it("blocks path injection and malformed IPC", () => {
    expect(() =>
      validateAction("open_folder", { id: "../../Windows" }),
    ).toThrow();
    expect(() => ipcSchemas.chat.parse({ chatId: "bad", text: "x" })).toThrow();
    expect(() =>
      ipcSchemas.saveSettings.parse({ preferences: defaults, admin: true }),
    ).toThrow();
    expect(() =>
      ipcSchemas.transcribe.parse({
        bytes: new Uint8Array(0),
        mime: "audio/webm",
      }),
    ).toThrow();
  });
  it("bounds context while preserving newest messages", () => {
    const input = [{ content: "aaa" }, { content: "bbb" }, { content: "ccc" }];
    expect(boundedContext(input, 6)).toEqual(input.slice(1));
  });
});
describe("persistence", () => {
  it("encrypts keys, restores preferences, and deletes secrets", () => {
    const root = mkdtempSync(join(tmpdir(), "abud-test-"));
    const encrypt = vi.fn((s: string) => Buffer.from("ciphertext-for-test"));
    const vault = {
      available: () => true,
      encrypt,
      decrypt: () => "test-secret",
    };
    try {
      const s = new Store(root, vault);
      s.settings({ ...defaults, volume: 0.3 }, "test-secret");
      expect(readFileSync(join(root, "abud-data.json"), "utf8")).not.toContain(
        "test-secret",
      );
      expect(s.snapshot()).not.toHaveProperty("keys");
      const restored = new Store(root, vault);
      expect(restored.data.preferences.volume).toBe(0.3);
      expect(restored.key("groq")).toBe("test-secret");
      restored.clearKeys();
      expect(new Store(root, vault).key("groq")).toBe("");
      expect(encrypt).toHaveBeenCalledTimes(1);
    } finally {
      rmSync(root, { recursive: true });
    }
  });
  it("fails closed without secure OS storage and persists notes/history", () => {
    const root = mkdtempSync(join(tmpdir(), "abud-test-"));
    const vault = {
      available: () => false,
      encrypt: () => Buffer.alloc(0),
      decrypt: () => "",
    };
    try {
      const s = new Store(root, vault);
      expect(() => s.settings(defaults, "private")).toThrow();
      s.newChat();
      s.note("Judul", "Isi");
      s.log("Test", "success", "OK");
      const r = new Store(root, vault);
      expect(r.data.notes[0].body).toBe("Isi");
      expect(r.data.conversations).toHaveLength(1);
      expect(r.data.activity).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true });
    }
  });
});
describe("providers and cancellation", () => {
  it.each([400, 401, 402, 403, 404, 422, 429, 500, 503])(
    "maps HTTP %s without leaking provider body",
    async (status) => {
      const mock = vi.fn(
        async () => new Response("secret provider body", { status }),
      );
      await expect(
        request(
          "https://example.com",
          {},
          new AbortController().signal,
          "Test",
          mock,
        ),
      ).rejects.toBeInstanceOf(ProviderError);
      expect(mock).toHaveBeenCalledTimes(1);
    },
  );
  it("reports offline safely", async () => {
    await expect(
      request(
        "https://example.com",
        {},
        new AbortController().signal,
        "Test",
        async () => {
          throw Error("secret");
        },
      ),
    ).rejects.toThrow("koneksi gagal");
  });
  it("honors cancellation and propagates abort signal", async () => {
    const c = new AbortController();
    c.abort();
    await expect(
      request("https://example.com", {}, c.signal, "Test", async (_, init) => {
        init!.signal!.throwIfAborted();
        return new Response();
      }),
    ).rejects.toThrow("Dibatalkan");
  });
  it("parses split SSE including fragmented Unicode", async () => {
    const bytes = new TextEncoder().encode(
      'data: {"value":"é"}\n\ndata: [DONE]\n\n',
    );
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (const b of bytes) c.enqueue(new Uint8Array([b]));
        c.close();
      },
    });
    const out = [];
    for await (const part of sse(stream, new AbortController().signal))
      out.push(part);
    expect(out).toEqual([{ value: "é" }]);
  });
  it("assembles streaming tool arguments", async () => {
    const lines = [
      {
        choices: [
          {
            delta: {
              content: "Cek. ",
              tool_calls: [
                {
                  index: 0,
                  id: "call_1",
                  function: { name: "current_time", arguments: "{" },
                },
              ],
            },
          },
        ],
      },
      {
        choices: [
          {
            delta: { tool_calls: [{ index: 0, function: { arguments: "}" } }] },
          },
        ],
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            lines.map((l) => "data: " + JSON.stringify(l) + "\n\n").join("") +
              "data: [DONE]\n\n",
          ),
      ),
    );
    try {
      const delta = vi.fn();
      const r = await completion(
        "test",
        "model",
        [],
        [],
        new AbortController().signal,
        delta,
      );
      expect(r.calls[0].function.arguments).toBe("{}");
      expect(r.text).toBe("Cek. ");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("validates empty transcription", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ text: "" })),
    );
    try {
      await expect(
        transcribe(
          "test",
          "whisper-large-v3-turbo",
          new Uint8Array(100),
          "audio/webm",
          new AbortController().signal,
        ),
      ).rejects.toThrow("Tidak ada ucapan");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("uses documented Fish headers and reference ID", async () => {
    const mock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", mock);
    try {
      expect(
        await synthesize(
          "test",
          "s2.1-pro-free",
          "voice-id",
          "Halo",
          new AbortController().signal,
        ),
      ).toEqual(new Uint8Array([1, 2, 3]));
      const init = mock.mock.calls[0] as unknown as [string, RequestInit];
      expect(init[0]).toBe("https://api.fish.audio/v1/tts");
      expect(JSON.parse(init[1].body as string)).toEqual({
        text: "Halo",
        reference_id: "voice-id",
        format: "mp3",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
describe("speech segmentation", () => {
  it("cleans markdown and preserves long response order", () => {
    const chunks = speechChunks(
      "# Halo **Bos**. " +
        "Kalimat panjang. ".repeat(200) +
        "\n```js\nsecret();\n```",
    );
    expect(chunks.every((c) => c.length <= 900)).toBe(true);
    expect(chunks.join(" ")).not.toContain("secret()");
    expect(chunks[0]).toContain("Halo Bos.");
    expect(chunks.join(" ")).toContain("Bagian kode tersedia di layar.");
  });
});

describe("interrupted streams", () => {
  it("does not mark truncated response as complete", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('data: {"text":"partial"}\n\n'));
        c.close();
      },
    });
    const read = async () => {
      for await (const part of sse(stream, new AbortController().signal)) {
        void part;
      }
    };
    await expect(read()).rejects.toThrow("stream terputus");
  });
});

describe("v0.2 transcription improvements", () => {
  it("uses vocabulary, Indonesian, verbose metadata and WAV", async () => {
    const mock = vi.fn(async () =>
      Response.json({
        text: "  Halo Bud  ",
        segments: [{ no_speech_prob: 0.01, avg_logprob: -0.1 }],
      }),
    );
    vi.stubGlobal("fetch", mock);
    try {
      expect(
        await transcribe(
          "fixture",
          "whisper-large-v3",
          new Uint8Array(200),
          "audio/wav",
          new AbortController().signal,
          "ABUD, Bos Bara",
        ),
      ).toBe("Halo Bud");
      const args = mock.mock.calls[0] as unknown as [string, RequestInit];
      const form = args[1].body as FormData;
      expect(form.get("prompt")).toBe("ABUD, Bos Bara");
      expect(form.get("language")).toBeNull();
      expect(form.get("response_format")).toBe("verbose_json");
      expect((form.get("file") as File).name).toBe("speech.wav");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rejects low-confidence noise instead of treating it as a PC command", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          text: "buka notepad",
          segments: [{ no_speech_prob: 0.95, avg_logprob: -2 }],
        }),
      ),
    );
    try {
      await expect(
        transcribe(
          "fixture",
          "whisper-large-v3",
          new Uint8Array(200),
          "audio/wav",
          new AbortController().signal,
        ),
      ).rejects.toThrow("Ucapan kurang jelas");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
