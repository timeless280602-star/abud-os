// macOS counterpart of the fixed read-only network probes in windows.ps1 (network-gateway, network-public,
// network-dns). Same output shape: five RTT samples (ms or null) or null when the target is not unique,
// and true/false/null for DNS. Never returns IPs, adapter names or DNS answers to the caller.
import { spawn } from "node:child_process";
import { lookup } from "node:dns/promises";
import { isIPv4 } from "node:net";

export type NetProbe = "network-gateway" | "network-public" | "network-dns";
export type MacNetPort = {
  run: (cmd: string, args: string[], signal: AbortSignal, timeoutMs: number) => Promise<{ code: number | null; out: string }>;
  resolve: (host: string, signal: AbortSignal) => Promise<boolean>;
  sleep: (ms: number) => Promise<void>;
};

/** `route -n get default` → the default IPv4 gateway, only when there is exactly one usable one. */
export function parseDefaultGateway(out: string): string | null {
  const found = [...out.matchAll(/^\s*gateway:\s*(\S+)\s*$/gim)].map((m) => m[1]).filter((ip) => isIPv4(ip) && ip !== "0.0.0.0" && !ip.startsWith("127."));
  const unique = [...new Set(found)];
  return unique.length === 1 ? unique[0] : null;
}

/** One `ping -c 1` reply → round-trip ms (bounded 0..1000) or null. */
export function parsePingRtt(out: string, code: number | null): number | null {
  if (code !== 0) return null;
  const m = /\btime[=<]\s*([0-9]+(?:\.[0-9]+)?)\s*ms\b/i.exec(out);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) && v >= 0 && v <= 1000 ? Math.round(v) : null;
}

export async function macNetworkProbe(mode: NetProbe, signal: AbortSignal, port: MacNetPort = realPort): Promise<unknown> {
  signal.throwIfAborted();
  if (mode === "network-dns") {
    try { return await port.resolve("example.com", AbortSignal.any([signal, AbortSignal.timeout(1500)])); }
    catch { signal.throwIfAborted(); return false; }
  }
  let target: string | null = null;
  if (mode === "network-public") target = "1.1.1.1";
  else {
    try { const r = await port.run("/sbin/route", ["-n", "get", "default"], signal, 3000); target = r.code === 0 ? parseDefaultGateway(r.out) : null; }
    catch { signal.throwIfAborted(); target = null; }
  }
  if (!target) return null;
  const samples: (number | null)[] = [];
  for (let i = 0; i < 5; i++) {
    signal.throwIfAborted();
    // -n numeric, -c 1 one echo, -W wait for the reply in milliseconds (macOS ping), like the 800 ms Windows probe.
    try { const r = await port.run("/sbin/ping", ["-n", "-c", "1", "-W", "800", target], signal, 2500); samples.push(parsePingRtt(r.out, r.code)); }
    catch { signal.throwIfAborted(); samples.push(null); }
    if (i < 4) await port.sleep(150);
  }
  return samples;
}

const realPort: MacNetPort = {
  run: (cmd, args, signal, timeoutMs) => new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, stdio: ["ignore", "pipe", "ignore"], env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C" } });
    let out = "", done = false;
    const finish = (err?: Error, code?: number | null) => {
      if (done) return; done = true; clearTimeout(timer); signal.removeEventListener("abort", abort);
      err ? reject(err) : resolve({ code: code ?? null, out });
    };
    const abort = () => { child.kill(); finish(Error("Dibatalkan.")); };
    const timer = setTimeout(() => { child.kill(); finish(undefined, null); }, timeoutMs);
    signal.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (b) => { if (out.length < 20000) out += b.toString(); });
    child.on("error", () => finish(Error("Perintah jaringan macOS tidak tersedia.")));
    child.on("close", (code) => finish(undefined, code));
  }),
  resolve: async (host, signal) => {
    const r = await Promise.race([
      lookup(host, { family: 4, all: true }),
      new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(Error("timeout")), { once: true })),
    ]);
    return Array.isArray(r) && r.length > 0;
  },
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};
