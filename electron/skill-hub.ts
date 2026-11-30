import { killTree } from "./process-tree";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  existsSync,
  mkdirSync,
  realpathSync,
  statSync,
  openSync,
  readSync,
  closeSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { verifyDocumentBytes, type DocCheck } from "../shared/document-verify";
import { join, relative, isAbsolute, extname } from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
export type SkillName = "browser" | "files" | "memory" | "meetily";
export const allowedTools: Record<SkillName, Set<string>> = {
  browser: new Set([
    "browser_navigate",
    "browser_navigate_back",
    "browser_snapshot",
    "browser_click",
    "browser_type",
    "browser_fill_form",
    "browser_press_key",
    "browser_select_option",
    "browser_tabs",
    "browser_wait_for",
    "browser_close",
  ]),
  files: new Set([
    "read_text_file",
    "read_file",
    "read_multiple_files",
    "list_directory",
    "list_directory_with_sizes",
    "directory_tree",
    "search_files",
    "get_file_info",
    "list_allowed_directories",
    "create_directory",
    "write_file",
    "edit_file",
    "move_file",
  ]),
  memory: new Set([
    "create_entities",
    "create_relations",
    "add_observations",
    "delete_entities",
    "delete_observations",
    "delete_relations",
    "read_graph",
    "search_nodes",
    "open_nodes",
  ]),
  meetily: new Set([
    "whoami",
    "list_meetings",
    "get_meeting",
    "get_transcript",
    "get_summary",
    "search_transcripts",
    "get_recording_state",
    "list_jobs",
    "get_job",
  ]),
};
export function within(root: string, path: string) {
  const rel = relative(root, path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}
/** Full device access (see device-access.ts): extra read roots with their own exclusions. */
export interface ReadAccess { roots: string[]; allows: (resolved: string) => boolean }
export function permittedFile(path: string, folders: string[], access?: ReadAccess) {
  const resolved = realpathSync(path);
  if (access?.allows(resolved)) return resolved;
  if (!folders.some((f) => within(realpathSync(f), resolved)))
    throw Error("File berada di luar folder skill yang diizinkan.");
  return resolved;
}
export interface SkillConfig {
  runtime: string;
  node: string;
  python: string;
  folders: string[];
  access?: ReadAccess;
  browser: boolean;
  files: boolean;
  memory: boolean;
  documents: boolean;
  upscayl: string;
  upscaylModels: string;
  buzz: string;
  meetily: string;
  wakeModel: string;
}
export class SkillHub {
  private sessions = new Map<
    SkillName,
    { client: Client; transport: StdioClientTransport }
  >();
  constructor(
    public config: SkillConfig,
    private dataRoot: string,
  ) {}
  async close() {
    const values = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.allSettled(values.map((s) => s.client.close()));
  }
  private async connect(name: SkillName) {
    const existing = this.sessions.get(name);
    if (existing) return existing.client;
    const c = this.config;
    if (name !== "meetily" && !c[name])
      throw Error(`Skill ${name} belum diaktifkan di Pengaturan.`);
    const entries = {
      browser: "@playwright/mcp/cli.js",
      files: "@modelcontextprotocol/server-filesystem/dist/index.js",
      memory: "@modelcontextprotocol/server-memory/dist/index.js",
    };
    let command = c.node,
      args: string[] = [];
    const env = getDefaultEnvironment();
    if (name === "meetily") {
      if (!c.meetily)
        throw Error("Pilih meetily-pro.exe dan aktifkan Automation API Pro.");
      command = c.meetily;
      args = ["mcp", "--read-only"];
      env.MEETILY_PRO_SERVER = "http://127.0.0.1:8420";
    } else {
      const entry = join(c.runtime, "node_modules", entries[name]);
      if (!existsSync(entry))
        throw Error(
          "Runtime skill belum terpasang. Jalankan SETUP_SKILLS.ps1 dalam patch.",
        );
      args = [entry];
    }
    if (name === "browser")
      args.push(
        "--browser",
        "chrome",
        "--user-data-dir",
        join(this.dataRoot, "skill-browser"),
        "--output-dir",
        join(this.dataRoot, "skill-browser-output"),
      );
    if (name === "files") {
      if (!c.folders.length)
        throw Error("Tambahkan folder khusus skill terlebih dahulu.");
      args.push("--confine-roots", ...c.folders);
    }
    if (name === "memory") {
      mkdirSync(join(this.dataRoot, "skill-memory"), { recursive: true });
      env.MEMORY_FILE_PATH = join(
        this.dataRoot,
        "skill-memory",
        "knowledge.jsonl",
      );
    }
    const transport = new StdioClientTransport({
      command,
      args,
      env,
      stderr: "pipe",
      maxBufferSize: 4 * 1024 * 1024,
    });
    transport.stderr?.on("data", () => {});
    const client = new Client(
      { name: "ABUD", version: "0.5.0" },
      { capabilities: {} },
    );
    try {
      await client.connect(transport, { timeout: 20000 });
      this.sessions.set(name, { client, transport });
      return client;
    } catch (e) {
      await transport.close().catch(() => {});
      throw Error(
        `Skill ${name} gagal tersambung: ${e instanceof Error ? e.message : "runtime tidak tersedia"}`,
      );
    }
  }
  async list(name: SkillName) {
    const client = await this.connect(name);
    const result = await client.listTools();
    return result.tools
      .filter((t) => allowedTools[name].has(t.name))
      .map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      }));
  }
  async call(
    name: SkillName,
    tool: string,
    args: Record<string, unknown>,
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    if (!allowedTools[name].has(tool))
      throw Error("Tool skill tidak diizinkan.");
    const client = await this.connect(name);
    signal.throwIfAborted();
    const abort = () => {
      const s = this.sessions.get(name);
      this.sessions.delete(name);
      void s?.client.close();
    };
    signal.addEventListener("abort", abort, { once: true });
    try {
      const result = await client.callTool(
        { name: tool, arguments: args },
        undefined,
        { signal, timeout: 90000 },
      );
      const blocks = Array.isArray(result.content)
        ? (result.content as { type: string; text?: string }[])
        : [];
      const text = blocks
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join("\n");
      if (result.isError) throw Error(text.slice(0, 2000) || "Skill gagal");
      return {
        untrustedData: text.slice(0, 24000),
        truncated: text.length > 24000,
      };
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }
}
export async function runProgram(
  exe: string,
  args: string[],
  input: unknown,
  signal: AbortSignal,
  timeout = 120000,
) {
  signal.throwIfAborted();
  return new Promise<string>((resolve, reject) => {
    const child = spawn(exe, args, {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      // Input is UTF-8 JSON. Without this, Windows Python reads stdin as cp1252 and every
      // non-ASCII character in generated documents ("•", "—", "é") becomes mojibake.
      env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    });
    let output = "",
      error = "";
    let finished = false;
    const finish = (e?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      e ? reject(e) : resolve(output);
    };
    const abort = () => {
      killTree(child);
      finish(Error("Dibatalkan. Periksa hasil parsial sebelum mengulang."));
    };
    const timer = setTimeout(() => {
      killTree(child);
      finish(Error("Batas waktu skill tercapai."));
    }, timeout);
    signal.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (b) => {
      output += b;
      if (output.length > 2 * 1024 * 1024) {
        killTree(child);
        finish(Error("Output skill terlalu besar."));
      }
    });
    child.stderr.on("data", (b) => {
      error = (error + b).slice(-2000);
    });
    child.on("error", () =>
      finish(
        Error(
          "Program skill tidak ditemukan/tidak dapat dijalankan. Periksa Pengaturan.",
        ),
      ),
    );
    child.on("close", (code) =>
      finish(
        code === 0
          ? undefined
          : Error(error || `Program berhenti dengan kode ${code}`),
      ),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(input === undefined ? "" : JSON.stringify(input));
  });
}
export function jobDirectory(dataRoot: string, label: string) {
  const path = join(
    dataRoot,
    "skill-output",
    `${label}-${Date.now()}-${randomUUID().slice(0, 6)}`,
  );
  mkdirSync(path, { recursive: true });
  return path;
}
export async function documentJob(
  c: SkillConfig,
  scripts: string,
  root: string,
  input: Record<string, unknown>,
  signal: AbortSignal,
) {
  if (!c.documents) throw Error("Skill dokumen belum aktif.");
  const job = jobDirectory(root, "document");
  const payload: Record<string, unknown> = { ...input, output: job };
  if (input.operation === "read") {
    const file = permittedFile(String(input.path), c.folders, c.access);
    if (statSync(file).size > 40 * 1024 * 1024)
      throw Error("Dokumen maksimal 40 MB.");
    if (
      ![
        ".pdf",
        ".docx",
        ".pptx",
        ".xlsx",
        ".xls",
        ".txt",
        ".md",
        ".csv",
        ".html",
        ".json",
      ].includes(extname(file).toLowerCase())
    )
      throw Error("Format dokumen belum didukung.");
    payload.path = file;
  }
  const out = JSON.parse(
    await runProgram(
      c.python,
      [join(scripts, "documents.py")],
      payload,
      signal,
    ),
  );
  if (input.operation !== "read" && out && typeof out.output === "string") {
    // Verify before reporting success: exists, not empty, right format signature.
    let check: DocCheck;
    try {
      const fd = openSync(out.output, "r"); const head = Buffer.alloc(8);
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      check = verifyDocumentBytes(out.output, statSync(out.output).size, head);
    } catch { check = { ok: false, reason: "file tidak ditemukan setelah dibuat" }; }
    if (!check.ok) throw Error(`Dokumen gagal diverifikasi: ${check.reason}.`);
    out.verified = { format: check.format, bytes: check.bytes };
  }
  return out;
}
export async function upscaleJob(
  c: SkillConfig,
  root: string,
  file: string,
  scale: number,
  signal: AbortSignal,
) {
  if (!c.upscayl || !c.upscaylModels)
    throw Error("Pilih upscayl-bin.exe dan folder models Upscayl.");
  const path = permittedFile(file, c.folders, c.access);
  if (![".png", ".jpg", ".jpeg", ".webp"].includes(extname(path).toLowerCase()))
    throw Error("Pilih gambar PNG/JPG/WebP.");
  const model = "upscayl-standard-4x";
  if (!existsSync(join(c.upscaylModels, model + ".param")))
    throw Error(
      "Model upscayl-standard-4x belum ditemukan. Pilih folder models yang benar.",
    );
  const output = join(jobDirectory(root, "upscayl"), "hasil.png");
  await runProgram(
    c.upscayl,
    [
      "-i",
      path,
      "-o",
      output,
      "-s",
      String(scale),
      "-m",
      c.upscaylModels,
      "-n",
      model,
      "-f",
      "png",
    ],
    undefined,
    signal,
    600000,
  );
  if (!existsSync(output) || statSync(output).size === 0)
    throw Error("Upscayl belum menghasilkan gambar.");
  return { output };
}
export async function buzzJob(
  c: SkillConfig,
  root: string,
  file: string,
  language: string,
  signal: AbortSignal,
) {
  if (!c.buzz) throw Error("Pilih executable Buzz di Pengaturan.");
  const path = permittedFile(file, c.folders, c.access);
  if (
    ![
      ".wav",
      ".mp3",
      ".mp4",
      ".m4a",
      ".webm",
      ".ogg",
      ".flac",
      ".mkv",
    ].includes(extname(path).toLowerCase())
  )
    throw Error("Format audio/video tidak didukung.");
  const output = jobDirectory(root, "buzz");
  const args = [
    "add",
    "--task",
    "transcribe",
    "--model-type",
    "fasterwhisper",
    "--model-size",
    "small",
    "--txt",
    "--output-directory",
    output,
    "--hide-gui",
    ...(language === "auto" ? [] : ["--language", language]),
    path,
  ];
  // Buzz may keep its GUI event loop alive. Wait for an actual exported transcript, not just process launch.
  const controller = new AbortController();
  const joined = AbortSignal.any([signal, controller.signal]);
  let failure: unknown;
  const worker = runProgram(c.buzz, args, undefined, joined, 600000).catch(
    (e) => {
      failure = e;
    },
  );
  try {
    let lastSize = -1,
      stable = 0;
    const start = Date.now();
    while (Date.now() - start < 590000) {
      signal.throwIfAborted();
      const files = readdirSync(output).filter((n) => n.endsWith(".txt"));
      if (files.length) {
        const transcript = readFileSync(join(output, files[0]), "utf8");
        const size = Buffer.byteLength(transcript);
        stable = size === lastSize ? stable + 1 : 0;
        lastSize = size;
        if (transcript.trim() && stable >= 3)
          return {
            output: join(output, files[0]),
            transcript: transcript.slice(0, 30000),
          };
      }
      if (failure) throw failure;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error("Buzz belum mengekspor transkrip dalam batas waktu.");
  } finally {
    controller.abort();
    await worker;
  }
}
