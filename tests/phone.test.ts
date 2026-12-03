vi.mock("node:os", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:os")>()),
  networkInterfaces: () => ({
    test: [{ family: "IPv4", internal: false, address: "192.168.1.8" }],
  }),
}));
import { startOnSharedPort } from "./helpers/phone-port";
import { it, expect, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { X509Certificate } from "node:crypto";
import { Agent, request } from "node:https";
import { checkServerIdentity } from "node:tls";
import {
  PhoneBridge,
  certificates,
  privateAddress,
  validToken,
} from "../electron/phone";
let root = "";
let bridge: PhoneBridge | undefined;
let agent: Agent | undefined;
afterEach(async () => {
  agent?.destroy();
  agent = undefined;
  await bridge?.stop();
  bridge = undefined;
  if (root) rmSync(root, { recursive: true, force: true });
});
it("restricts private addresses and rejects absent/wrong pairing tokens", () => {
  for (const ip of [
    "192.168.1.4",
    "10.0.0.2",
    "172.16.1.8",
    "::ffff:192.168.1.2",
    "127.0.0.1",
  ])
    expect(privateAddress(ip)).toBe(true);
  for (const ip of [
    "8.8.8.8",
    "172.32.1.2",
    "192.168.1.900",
    "evil",
    "::1",
    "192.169.0.1",
  ])
    expect(privateAddress(ip)).toBe(false);
  expect(validToken(undefined, "secret")).toBe(false);
  expect(validToken("Bearer wrong", "secret")).toBe(false);
  expect(validToken("Bearer secret", "secret")).toBe(true);
  expect(validToken("Bearer ", "")).toBe(false);
});
it("generates verifiable TLS certificates for LAN and preserves CA between sessions", () => {
  root = mkdtempSync(join(tmpdir(), "abud-tls-"));
  const a = certificates(root, ["192.168.1.8"]),
    b = certificates(root, ["192.168.1.9"]);
  const ca = new X509Certificate(a.ca),
    leaf = new X509Certificate(a.cert);
  expect(ca.ca).toBe(true);
  expect(leaf.ca).toBe(false);
  expect(leaf.verify(ca.publicKey)).toBe(true);
  expect(leaf.checkIP("192.168.1.8")).toBe("192.168.1.8");
  expect(leaf.checkIP("192.168.2.8")).toBeUndefined();
  expect(a.ca).toBe(b.ca);
});
it("requires token and same origin, rejects arbitrary methods and revokes sessions", async () => {
  root = mkdtempSync(join(tmpdir(), "abud-bridge-"));
  const calls: string[] = [];
  bridge = new PhoneBridge(
    root,
    join(process.cwd(), "public"),
    async (method) => {
      calls.push(method);
      return "fixture";
    },
    async () => {},
  );
  const s = await startOnSharedPort(() => bridge!.start());
  agent = new Agent({ keepAlive: true });
  const ca = certificates(root, ["127.0.0.1"]).ca;
  const send = (
    method: string,
    token = s.token,
    origin = "https://127.0.0.1:3210",
    host = "127.0.0.1:3210",
  ) =>
    new Promise<{ status: number; data: any }>((resolve, reject) => {
      const r = request(
        {
          agent,
          hostname: "127.0.0.1",
          port: 3210,
          path: "/api",
          method: "POST",
          ca,
          checkServerIdentity: (_host, cert) =>
            checkServerIdentity("127.0.0.1", cert),
          headers: {
            Host: host,
            Origin: origin,
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
        },
        (res) => {
          let text = "";
          res.on("data", (b) => (text += b));
          res.on("error", reject);
          res.on("end", () => {
            try {
              resolve({ status: res.statusCode!, data: JSON.parse(text) });
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      r.setTimeout(5000, () => r.destroy(new Error("Phone test request timeout")));
      r.on("error", (error) => reject(new Error(`Phone test ${method} (${host}): ${error.message}`, { cause: error })));
      r.end(JSON.stringify({ method }));
    });
  expect((await send("newChat")).status).toBe(200);
  expect((await send("newChat", "wrong")).status).toBe(403);
  expect((await send("newChat", s.token, "https://evil.example")).status).toBe(
    403,
  );
  expect(
    (await send("newChat", s.token, "https://evil.example", "evil.example"))
      .status,
  ).toBe(403);
  expect((await send("mobileDashboard", "wrong")).status).toBe(403);
  expect((await send("mobileDashboard", s.token, "https://evil.example")).status).toBe(403);
  expect((await send("mobileDashboard")).status).toBe(200);
  expect((await send("mobileFile", "wrong")).status).toBe(403);
  expect((await send("mobileUpload", "wrong")).status).toBe(403);
  expect((await send("mobileUpload", s.token, "https://evil.example")).status).toBe(403);
  expect((await send("mobileUpload")).status).toBe(200);
  expect((await send("mobileReceiveArm")).status).toBe(400);
  expect((await send("mobileReceiveSave")).status).toBe(400);
  expect((await send("mobileReceiveDiscard")).status).toBe(400);
  expect((await send("mobileShare")).status).toBe(400);
  expect((await send("meetingArm")).status).toBe(400);
  expect((await send("snapshot")).status).toBe(400);
  expect((await send("saveSettings")).status).toBe(400);
  expect(calls).toEqual(["newChat", "mobileDashboard", "mobileUpload"]);
  await bridge.stop();
  expect(bridge.status().token).toBe("");
  // Do not reuse pooled HTTPS sockets from the stopped pairing session.
  // The old token must still be rejected on a genuinely fresh connection.
  agent?.destroy();
  agent = new Agent({ keepAlive: true });
  const newer = await startOnSharedPort(() => bridge!.start());
  expect(newer.token).not.toBe(s.token);
  expect((await send("newChat")).status).toBe(403);
  expect((await send("newChat", newer.token)).status).toBe(200);
  expect(calls).toEqual(["newChat", "mobileDashboard", "mobileUpload", "newChat"]);
}, 20000);
it("serves the installable app files and the share-target page, but no other query paths", async () => {
  root = mkdtempSync(join(tmpdir(), "abud-bridge-"));
  bridge = new PhoneBridge(root, join(process.cwd(), "public"), async () => "x", async () => {});
  await startOnSharedPort(() => bridge!.start());
  agent = new Agent({ keepAlive: true });
  const ca = certificates(root, ["127.0.0.1"]).ca;
  const get = (path: string) => new Promise<{ status: number; type: string; body: string }>((resolve, reject) => {
    const r = request({ agent, hostname: "127.0.0.1", port: 3210, path, method: "GET", ca, checkServerIdentity: (_h, c) => checkServerIdentity("127.0.0.1", c), headers: { Host: "127.0.0.1:3210" } }, (res) => {
      let body = ""; res.on("data", (b) => (body += b)); res.on("end", () => resolve({ status: res.statusCode!, type: String(res.headers["content-type"]), body }));
    });
    r.on("error", reject); r.end();
  });
  const m = await get("/manifest.webmanifest");
  expect(m.status).toBe(200);
  expect(JSON.parse(m.body).share_target.action).toBe("/");
  expect((await get("/sw.js")).type).toContain("javascript");
  const shared = await get("/?title=Resep&text=Coba%20ini%20(enak)&url=https%3A%2F%2Fcontoh.id");
  expect(shared.status).toBe(200);
  expect(shared.body).toContain('rel="manifest"');
  expect((await get("/phone.js?x=1")).status).not.toBe(200);
  expect((await get("/?a=<script>")).status).not.toBe(200);
});
