import { describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { killTree, treeKillCommand } from "../electron/process-tree";

describe("process tree cleanup", () => {
  it("uses taskkill /T /F on Windows so child processes of children end too", () => {
    expect(treeKillCommand(1234, "win32")).toEqual({ exe: "taskkill.exe", args: ["/PID", "1234", "/T", "/F"] });
  });
  it("has no tree command elsewhere and rejects bad pids", () => {
    expect(treeKillCommand(1234, "darwin")).toBeUndefined();
    expect(treeKillCommand(0, "win32")).toBeUndefined();
    expect(treeKillCommand(Number.NaN, "win32")).toBeUndefined();
  });
  it("ends a running child and ignores missing or finished ones", async () => {
    killTree(undefined);
    const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { stdio: "ignore" });
    await new Promise((r) => child.once("spawn", r));
    const exited = new Promise((r) => child.once("exit", r));
    killTree(child);
    await exited;
    expect(child.exitCode !== null || child.signalCode !== null).toBe(true);
    killTree(child);
  });
});
