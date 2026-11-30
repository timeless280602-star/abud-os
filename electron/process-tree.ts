import { spawnSync, type ChildProcess } from "node:child_process";

/** Command that ends a child process together with everything it started (Windows needs taskkill /T). */
export function treeKillCommand(pid: number, platform: NodeJS.Platform = process.platform) {
  if (!Number.isInteger(pid) || pid <= 0) return undefined;
  return platform === "win32" ? { exe: "taskkill.exe", args: ["/PID", String(pid), "/T", "/F"] } : undefined;
}

/** Ends a child and its own children, so nothing ABUD started keeps running after ABUD quits. */
export function killTree(child: ChildProcess | undefined, platform: NodeJS.Platform = process.platform) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const cmd = child.pid ? treeKillCommand(child.pid, platform) : undefined;
  if (cmd) {
    try {
      const r = spawnSync(cmd.exe, cmd.args, { windowsHide: true, stdio: "ignore", timeout: 5000 });
      if (r.status === 0) return;
    } catch { /* fall back to a plain kill */ }
  }
  try { child.kill(); } catch { /* already exited */ }
}
