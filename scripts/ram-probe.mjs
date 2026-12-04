// RC35 mode hemat: starts a packaged ABUD with an empty test profile, waits, and sums the RAM (RSS)
// of ABUD and every helper process it started. Fails above ABUD_RAM_LIMIT_MB (default 1200).
// Usage: node scripts/ram-probe.mjs "<path to ABUD executable>" [seconds]
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const exe = process.argv[2];
const wait = Number(process.argv[3] || 30);
const limit = Number(process.env.ABUD_RAM_LIMIT_MB || 1200);
if (!exe) { console.error("usage: ram-probe <exe> [seconds]"); process.exit(2); }

function table() {
  if (process.platform === "win32") {
    const out = execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId) $($_.ParentProcessId) $([math]::Round($_.WorkingSetSize/1024)) $($_.Name)\" }"], { encoding: "utf8" });
    return out.trim().split(/\r?\n/).map((l) => l.trim().split(/\s+/)).map(([pid, ppid, kb, ...n]) => ({ pid: +pid, ppid: +ppid, kb: +kb, name: n.join(" ") }));
  }
  const out = execFileSync("ps", ["-axo", "pid=,ppid=,rss=,comm="], { encoding: "utf8" });
  return out.trim().split("\n").map((l) => l.trim().split(/\s+/)).map(([pid, ppid, kb, ...n]) => ({ pid: +pid, ppid: +ppid, kb: +kb, name: n.join(" ") }));
}
function tree(root, rows) {
  const keep = new Set([root]);
  for (let grew = true; grew;) { grew = false; for (const r of rows) if (!keep.has(r.pid) && keep.has(r.ppid)) { keep.add(r.pid); grew = true; } }
  return rows.filter((r) => keep.has(r.pid));
}

const data = mkdtempSync(join(tmpdir(), "abud-ram-"));
const child = spawn(exe, [], { env: { ...process.env, ABUD_TEST_DATA: data }, stdio: "ignore" });
const samples = [];
const started = Date.now();
await new Promise((r) => setTimeout(r, 5000));
while (Date.now() - started < wait * 1000) {
  if (child.exitCode !== null) { console.error(`ABUD exited early with ${child.exitCode}`); process.exit(1); }
  const procs = tree(child.pid, table());
  samples.push(Math.round(procs.reduce((n, p) => n + p.kb, 0) / 1024));
  await new Promise((r) => setTimeout(r, 2000));
}
const procs = tree(child.pid, table());
child.kill();
const last = samples.at(-1) ?? 0, peak = Math.max(0, ...samples);
const report = { platform: process.platform, arch: process.arch, seconds: wait, processes: procs.length, ramMB: last, peakMB: peak, limitMB: limit,
  byProcess: procs.map((p) => ({ name: p.name.split("/").pop(), mb: Math.round(p.kb / 1024) })).sort((a, b) => b.mb - a.mb).slice(0, 8) };
console.log(JSON.stringify(report, null, 2));
if (peak > limit) { console.error(`RAM ${peak} MB is above the ${limit} MB limit`); process.exit(1); }
