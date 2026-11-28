import { it, expect, vi, afterEach } from "vitest";
import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import { join } from "node:path";
import { readFileSync, statSync } from "node:fs";
vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("node:fs", async (original) => ({
  ...(await original<typeof import("node:fs")>()),
  existsSync: vi.fn(() => true),
}));
import { spawn } from "node:child_process";
import { openChrome, windowsCommand } from "../electron/desktop-tools";
const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
afterEach(() => {
  Object.defineProperty(process, "platform", platform);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
it("opens Chrome using argument array, without evaluating query as a command", async () => {
  Object.defineProperty(process, "platform", { value: "win32" });
  const child = Object.assign(new EventEmitter(), { unref: vi.fn() });
  vi.mocked(spawn).mockImplementation((..._args: any[]) => {
    queueMicrotask(() => child.emit("spawn"));
    return child as any;
  });
  vi.stubEnv("PROGRAMFILES", "C:/Program Files");
  const url =
    "https://www.youtube.com/results?search_query=Bara%20%26%20%24(test)";
  await openChrome(url);
  const args = vi.mocked(spawn).mock.lastCall!;
  expect(args[1]).toEqual(["--new-tab", url]);
  expect(args[2]).toMatchObject({ shell: false });
});
it("keeps typing text in JSON stdin, separate from fixed PowerShell code", async () => {
  Object.defineProperty(process, "platform", { value: "win32" });
  let stdin = "";
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: vi.fn(),
    stdin: new Writable({
      write(chunk, _encoding, done) {
        stdin += chunk.toString();
        done();
      },
      final(done) {
        queueMicrotask(() => {
          child.stdout.write(
            JSON.stringify({ ok: true, value: { characters: 8 } }),
          );
          child.emit("close", 0);
        });
        done();
      },
    }),
  });
  let source = "";
  let helper = "";
  vi.mocked(spawn).mockImplementation((_exe,args) => {
    const argv=args as string[];
    expect(argv).toContain("-File");
    helper=argv.at(-1)!;
    source=readFileSync(helper,"utf8");
    expect(source.charCodeAt(0)).toBe(0xfeff);
    return child as any;
  });
  const input = {
    mode: "type",
    text: '$([evil]) {ENTER} " العربية',
    target: { handle: "42", pid: 5, started: "123", app: "chrome" },
  };
  const result = await windowsCommand(
    join(process.cwd(), "electron/windows.ps1"),
    input,
  );
  expect(result.characters).toBe(8);
  expect(JSON.parse(stdin)).toEqual(input);
  const args = vi.mocked(spawn).mock.lastCall!;
  expect(args[2]).toMatchObject({ shell: false, windowsHide: true });
  const cmd = args[1] as string[];
  expect(cmd).not.toContain("-EncodedCommand");
  expect(cmd.join(" ").length).toBeLessThan(32767);
  expect(helper).not.toContain("app.asar");
  expect(() => statSync(helper)).toThrow();
  expect(source).not.toContain(input.text);
  expect(source).toContain("SendInput");
  expect(source).toContain("IsPassword");
});
it("aborted task cannot launch a typing helper", async () => {
  Object.defineProperty(process, "platform", { value: "win32" });
  vi.mocked(spawn).mockClear();
  const c = new AbortController();
  c.abort();
  await expect(
    windowsCommand("unused", { mode: "type", text: "a" }, c.signal),
  ).rejects.toThrow();
  expect(spawn).not.toHaveBeenCalled();
});
