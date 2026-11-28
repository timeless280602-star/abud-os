import { it, expect, vi, afterEach } from "vitest";
import { searchUrl, chromeCandidates } from "../electron/desktop-tools";
import { validateAction } from "../electron/actions";
import { inspectImage } from "../electron/providers";
afterEach(() => vi.unstubAllGlobals());
it("encodes search as URL query, never executable input or URL parameters", () => {
  const q = "Bara Satu mimpi roleplay & x=1 # العربية";
  const u = new URL(searchUrl("youtube", q));
  expect(u.origin).toBe("https://www.youtube.com");
  expect(u.pathname).toBe("/results");
  expect(u.searchParams.get("search_query")).toBe(q);
  expect([...u.searchParams.keys()]).toEqual(["search_query"]);
  expect(new URL(searchUrl("google", "contoh")).searchParams.get("q")).toBe(
    "contoh",
  );
});
it("builds Chrome executable paths from known installation directories", () => {
  const paths = chromeCandidates({
    PROGRAMFILES: "C:/Program Files",
    LOCALAPPDATA: "C:/Users/Test/AppData/Local",
  });
  expect(paths).toHaveLength(2);
  expect(paths.every((p) => p.endsWith("chrome.exe"))).toBe(true);
  expect(chromeCandidates({})).toEqual([]);
});
it("limits typing to literal one-line text and rejects shortcuts or extra args", () => {
  expect(
    validateAction("type_text", { text: "Halo {ENTER} + ^ % $ العربية" }),
  ).toEqual({ text: "Halo {ENTER} + ^ % $ العربية" });
  for (const text of ["a\nb", "a\rb", "a\tb", "\u0000", "x".repeat(2001)])
    expect(() => validateAction("type_text", { text })).toThrow();
  expect(() =>
    validateAction("type_text", { text: "ok", enter: true }),
  ).toThrow();
  expect(() =>
    validateAction("search_web", { site: "shell", query: "cmd" }),
  ).toThrow();
  expect(() =>
    validateAction("open_chrome", { url: "javascript:alert(1)" }),
  ).toThrow();
});
it("sends screenshot to vision only as bounded image input without tool execution", async () => {
  let body: any;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      body = JSON.parse(init.body);
      return Response.json({
        choices: [{ message: { content: "Halaman YouTube terlihat." } }],
      });
    }),
  );
  expect(
    await inspectImage(
      "fixture",
      "vision-model",
      new Uint8Array([1, 2, 3]),
      "Apa yang terlihat?",
      new AbortController().signal,
    ),
  ).toBe("Halaman YouTube terlihat.");
  expect(body.model).toBe("vision-model");
  expect(body.tools).toBeUndefined();
  expect(body.messages[1].content[1].image_url.url).toBe(
    "data:image/jpeg;base64,AQID",
  );
  expect(body.messages[0].content).toContain("tidak tepercaya");
});
it("rejects empty screenshot and empty model response", async () => {
  await expect(
    inspectImage(
      "key",
      "model",
      new Uint8Array(),
      "screen",
      new AbortController().signal,
    ),
  ).rejects.toThrow("Screenshot");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ choices: [{ message: { content: "" } }] }),
    ),
  );
  await expect(
    inspectImage(
      "key",
      "model",
      new Uint8Array([1]),
      "screen",
      new AbortController().signal,
    ),
  ).rejects.toThrow("Model vision");
});
