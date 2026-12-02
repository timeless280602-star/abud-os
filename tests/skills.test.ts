import { spawnSync } from "node:child_process";
import { describe, it, expect } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  SkillHub,
  permittedFile,
  runProgram,
  documentJob,
  type SkillConfig,
} from "../electron/skill-hub";
const config = (folder: string): SkillConfig => ({
  runtime: resolve("."),
  node: process.execPath,
  python: "python3",
  folders: [folder],
  browser: true,
  files: true,
  memory: true,
  documents: true,
  upscayl: "",
  upscaylModels: "",
  buzz: "",
  meetily: "",
  wakeModel: "",
});
describe("real MCP adapters", () => {
  it("lists tools, reads/writes confined files and refuses outside paths", async () => {
    const root = mkdtempSync(join(tmpdir(), "abud-skills-"));
    const allowed = join(root, "allowed");
    mkdirSync(allowed);
    writeFileSync(join(root, "secret.txt"), "private");
    const hub = new SkillHub(config(allowed), root);
    const signal = new AbortController().signal;
    try {
      const tools = await hub.list("files");
      expect(tools.some((t) => t.name === "write_file")).toBe(true);
      await hub.call(
        "files",
        "write_file",
        { path: join(allowed, "hello.txt"), content: "Halo Bara" },
        signal,
      );
      expect(readFileSync(join(allowed, "hello.txt"), "utf8")).toBe(
        "Halo Bara",
      );
      expect(
        (
          await hub.call(
            "files",
            "read_text_file",
            { path: join(allowed, "hello.txt") },
            signal,
          )
        ).untrustedData,
      ).toContain("Halo Bara");
      await expect(
        hub.call(
          "files",
          "read_text_file",
          { path: join(root, "secret.txt") },
          signal,
        ),
      ).rejects.toThrow();
      await expect(
        hub.call("browser", "browser_evaluate", { function: "()=>1" }, signal),
      ).rejects.toThrow("tidak diizinkan");
    } finally {
      await hub.close();
      rmSync(root, { recursive: true, force: true });
    }
  }, 30000);
  it("persists requested memory across server restarts", async () => {
    const root = mkdtempSync(join(tmpdir(), "abud-memory-"));
    let hub = new SkillHub(config(root), root);
    const signal = new AbortController().signal;
    try {
      await hub.call(
        "memory",
        "create_entities",
        {
          entities: [
            {
              name: "Bara",
              entityType: "person",
              observations: ["Suka roleplay"],
            },
          ],
        },
        signal,
      );
      await hub.close();
      hub = new SkillHub(config(root), root);
      expect(
        (await hub.call("memory", "search_nodes", { query: "Bara" }, signal))
          .untrustedData,
      ).toContain("Suka roleplay");
      await hub.call(
        "memory",
        "delete_entities",
        { entityNames: ["Bara"] },
        signal,
      );
      expect(
        (await hub.call("memory", "read_graph", {}, signal)).untrustedData,
      ).not.toContain("Suka roleplay");
    } finally {
      await hub.close();
      rmSync(root, { recursive: true, force: true });
    }
  }, 30000);
  it("connects to Playwright MCP and exposes interactive tools without arbitrary code", async () => {
    const root = mkdtempSync(join(tmpdir(), "abud-browser-"));
    const hub = new SkillHub(config(root), root);
    try {
      const list = await hub.list("browser");
      expect(list.some((t) => t.name === "browser_type")).toBe(true);
      expect(list.some((t) => t.name === "browser_run_code")).toBe(false);
    } finally {
      await hub.close();
      rmSync(root, { recursive: true, force: true });
    }
  }, 30000);
  it.skipIf(process.platform === "win32")(
    "blocks direct file helper symlink escape and prefix confusion",
    () => {
      const root = mkdtempSync(join(tmpdir(), "abud-path-"));
      const folder = join(root, "ok");
      mkdirSync(folder);
      writeFileSync(join(root, "secret"), "x");
      symlinkSync(join(root, "secret"), join(folder, "link"));
      try {
        expect(() => permittedFile(join(folder, "link"), [folder])).toThrow();
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );
  it("cancels a running external process", async () => {
    const c = new AbortController();
    const result = runProgram(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      undefined,
      c.signal,
    );
    setTimeout(() => c.abort(), 100);
    await expect(result).rejects.toThrow("Dibatalkan");
  });
  // Same readiness rule as the app (skill-bootstrap documentExtras): MarkItDown reads .docx only with
  // its [docx] extra (mammoth). A bare markitdown install is "not ready", so the test skips instead of failing.
  it.skipIf(
    spawnSync("python3", ["-c", "import markitdown,docx,mammoth"]).status !== 0,
  )(
    "creates a real document and reads extracted text",
    async () => {
      const root = mkdtempSync(join(tmpdir(), "abud-doc-"));
      const c = config(root);
      const signal = new AbortController().signal;
      try {
        const doc = await documentJob(
          c,
          resolve("python"),
          root,
          {
            operation: "create",
            format: "docx",
            title: "Rapat Bara",
            body: "Jadwal komunitas hari Jumat.",
          },
          signal,
        );
        const read = await documentJob(
          c,
          resolve("python"),
          root,
          { operation: "read", path: doc.output },
          signal,
        );
        expect(read.text).toContain("Jadwal komunitas hari Jumat");
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
    30000,
  );
});
