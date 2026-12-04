import { createServer as httpsServer, type Server } from "node:https";
import {
  createServer as httpServer,
  type Server as HttpServer,
  type IncomingMessage,
} from "node:http";
import { networkInterfaces } from "node:os";
import { randomBytes, timingSafeEqual, X509Certificate } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import forge from "node-forge";
import type { TrustedDevice, TrustedDeviceRegistry, PairRequest } from "./connect/trusted-devices";
import { methodPermission, signedHeaders } from "./connect/signed-http";
export function privateAddress(ip = "") {
  ip = ip.replace(/^::ffff:/, "");
  const n = ip.split(".").map(Number);
  return (
    n.length === 4 &&
    n.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) &&
    (n[0] === 10 ||
      (n[0] === 192 && n[1] === 168) ||
      (n[0] === 172 && n[1] >= 16 && n[1] <= 31) ||
      ip === "127.0.0.1")
  );
}
/** Private overlay VPN range (RFC 6598 CGNAT), used by Tailscale and similar WireGuard meshes. */
export function overlayAddress(ip = "") {
  ip = ip.replace(/^::ffff:/, "");
  const n = ip.split(".").map(Number);
  return n.length === 4 && n.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) && n[0] === 100 && n[1] >= 64 && n[1] <= 127;
}
export function overlayAddresses() {
  return [...new Set(Object.values(networkInterfaces()).flat().filter((x) => x?.family === "IPv4" && !x.internal && overlayAddress(x.address)).map((x) => x!.address))];
}
/**
 * Which network a request came through. LAN: private address to a LAN host name. Remote: overlay VPN
 * address to the PC's own overlay address, only when the owner enabled it (remoteHosts non-empty).
 */
export function accessRoute(remoteAddress: string | undefined, host: string | undefined, lanHosts: Set<string>, remoteHosts: Set<string>): "lan" | "remote" | null {
  if (remoteHosts.size && overlayAddress(remoteAddress) && remoteHosts.has(host ?? "")) return "remote";
  if (privateAddress(remoteAddress) && lanHosts.has(host ?? "")) return "lan";
  return null;
}
export function localAddresses() {
  return [
    ...new Set(
      Object.values(networkInterfaces())
        .flat()
        .filter(
          (x) =>
            x?.family === "IPv4" && !x.internal && privateAddress(x.address),
        )
        .map((x) => x!.address),
    ),
  ];
}
export function validToken(header: string | undefined, token: string) {
  const a = Buffer.from(header ?? ""),
    b = Buffer.from("Bearer " + token);
  return !!token && a.length === b.length && timingSafeEqual(a, b);
}
export function certificates(root: string, ips: string[]) {
  const path = join(root, "phone-tls.json");
  let caKey: forge.pki.rsa.PrivateKey, ca: forge.pki.Certificate;
  if (existsSync(path)) {
    const saved = JSON.parse(readFileSync(path, "utf8"));
    caKey = forge.pki.privateKeyFromPem(saved.key);
    ca = forge.pki.certificateFromPem(saved.cert);
    if (ca.validity.notAfter.getTime() < Date.now() + 86400000)
      throw Error(
        "Sertifikat pairing kedaluwarsa. Tutup ABUD, cadangkan lalu hapus phone-tls.json di AppData dan pasangkan ulang.",
      );
  } else {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    caKey = keys.privateKey;
    ca = forge.pki.createCertificate();
    ca.publicKey = keys.publicKey;
    ca.serialNumber = "01" + randomBytes(15).toString("hex");
    ca.validity.notBefore = new Date(Date.now() - 300000);
    ca.validity.notAfter = new Date(Date.now() + 365 * 86400000);
    ca.setSubject([
      {
        name: "commonName",
        value: "ABUD Local Pairing " + randomBytes(3).toString("hex"),
      },
    ]);
    ca.setIssuer(ca.subject.attributes);
    ca.setExtensions([
      {
        name: "basicConstraints",
        cA: true,
        critical: true,
        pathLenConstraint: 0,
      },
      { name: "keyUsage", keyCertSign: true, cRLSign: true, critical: true },
    ]);
    ca.sign(caKey, forge.md.sha256.create());
    writeFileSync(
      path,
      JSON.stringify({
        key: forge.pki.privateKeyToPem(caKey),
        cert: forge.pki.certificateToPem(ca),
      }),
      { mode: 0o600 },
    );
  }
  const keys = forge.pki.rsa.generateKeyPair(2048),
    cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01" + randomBytes(15).toString("hex");
  cert.validity.notBefore = new Date(Date.now() - 300000);
  cert.validity.notAfter = new Date(
    Math.min(ca.validity.notAfter.getTime(), Date.now() + 90 * 86400000),
  );
  cert.setSubject([{ name: "commonName", value: "ABUD Companion" }]);
  cert.setIssuer(ca.subject.attributes);
  cert.setExtensions([
    { name: "basicConstraints", cA: false, critical: true },
    {
      name: "keyUsage",
      digitalSignature: true,
      keyEncipherment: true,
      critical: true,
    },
    { name: "extKeyUsage", serverAuth: true },
    {
      name: "subjectAltName",
      altNames: [...ips, "127.0.0.1"].map((ip) => ({ type: 7, ip })),
    },
  ]);
  cert.sign(caKey, forge.md.sha256.create());
  const pem = forge.pki.certificateToPem(ca);
  return {
    key: forge.pki.privateKeyToPem(keys.privateKey),
    cert: forge.pki.certificateToPem(cert) + pem,
    ca: pem,
    fingerprint: new X509Certificate(pem).fingerprint256,
  };
}
export class PhoneBridge {
  private server?: Server;
  private bootstrap?: HttpServer;
  private token = "";
  private ips: string[] = [];
  private overlayIps: string[] = [];
  private fingerprint = "";
  private running = false;
  private starting = false;
  private stopping?: Promise<void>;
  constructor(
    private root: string,
    private publicRoot: string,
    private call: (method: string, input: unknown, device?: TrustedDevice, remote?: boolean) => Promise<unknown>,
    private cancel: () => Promise<void>,
    private trust?: {
      registry: TrustedDeviceRegistry;
      approve: (d: Pick<TrustedDevice, "name" | "platform" | "category">, fingerprint: string) => Promise<boolean>;
      /** Remote Connect over a private overlay VPN; off unless the owner enables it. Read at start. */
      overlay?: () => boolean;
    },
  ) {}
  get enabled() {
    return this.running;
  }
  status() {
    return {
      enabled: this.running,
      urls: this.ips.map((ip) => "https://" + ip + ":3210"),
      remoteUrls: this.overlayIps.map((ip) => "https://" + ip + ":3210"),
      certificateUrls: this.ips.map(
        (ip) => "http://" + ip + ":3211/abud-ca.crt",
      ),
      token: this.token,
      fingerprint: this.fingerprint,
    };
  }
  async start() {
    if (this.stopping) await this.stopping;
    if (this.running) return this.status();
    if (this.starting) throw Error("Pairing sedang disiapkan.");
    this.starting = true;
    try {
      this.ips = localAddresses();
      if (!this.ips.length) throw Error("Sambungkan PC ke Wi-Fi/LAN privat.");
      this.overlayIps = this.trust?.overlay?.() ? overlayAddresses() : [];
      const tls = certificates(this.root, [...this.ips, ...this.overlayIps]);
      this.fingerprint = tls.fingerprint;
      this.token = randomBytes(24).toString("hex");
      const hosts = new Set(
        [...this.ips, "127.0.0.1"].map((ip) => ip + ":3210"),
      );
      const remoteHosts = new Set(this.overlayIps.map((ip) => ip + ":3210"));
      this.server = httpsServer(
        { key: tls.key, cert: tls.cert, minVersion: "TLSv1.2" },
        async (req, res) => {
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Referrer-Policy", "no-referrer");
          res.setHeader(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
          );
          const fail = (status: number, message: string) => {
            res.writeHead(status, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: message }));
          };
          const route = accessRoute(req.socket.remoteAddress, req.headers.host, hosts, remoteHosts);
          const viaOverlay = route === "remote";
          if (!this.running || !route) {
            fail(403, "Akses ditolak");
            return;
          }
          const assets: Record<string, [string, string]> = {
            "/": ["phone.html", "text/html; charset=utf-8"],
            "/phone.js": ["phone.js", "text/javascript"],
            "/phone.css": ["phone.css", "text/css"],
            "/abud-brand.png": ["abud-brand.png", "image/png"],
            "/voice-capture.js": ["voice-capture.js", "text/javascript"],
            "/manifest.webmanifest": ["manifest.webmanifest", "application/manifest+json"],
            "/sw.js": ["sw.js", "text/javascript"],
          };
          // Android "Share to ABUD" opens /?text=...; the query is read by the page, never by the server.
          const assetPath = req.method === "GET" && /^\/\?[\w=&%.+~!*'()-]{0,4000}$/.test(req.url ?? "") ? "/" : req.url ?? "";
          if (req.method === "GET" && Object.hasOwn(assets, assetPath)) {
            try {
              const [file, mime] = assets[assetPath];
              res.writeHead(200, { "Content-Type": mime });
              res.end(readFileSync(join(this.publicRoot, file)));
            } catch {
              res.destroy();
            }
            return;
          }
          const signed = signedHeaders(req.headers);
          // Over the overlay only already-trusted devices may call the API: no session code, no new pairing.
          if (viaOverlay && (req.url !== "/api" || !signed) && req.method === "POST") {
            fail(403, "Akses jarak jauh hanya untuk perangkat tepercaya. Pasangkan dulu di Wi-Fi yang sama.");
            return;
          }
          if (
            req.method !== "POST" ||
            (req.url !== "/api" && req.url !== "/pair") ||
            req.headers.origin !== "https://" + req.headers.host ||
            (req.url === "/api" && !signed && !validToken(req.headers.authorization, this.token)) ||
            (req.url === "/pair" && !this.trust)
          ) {
            fail(403, "Pairing tidak valid. Periksa kode di PC.");
            return;
          }
          if (req.headers["content-type"] !== "application/json") {
            fail(415, "Format tidak didukung");
            return;
          }
          if (req.url === "/pair") {
            try {
              const raw = await readBody(req, 16 * 1024);
              const d = await this.trust!.registry.pair(JSON.parse(raw) as PairRequest, this.trust!.approve);
              if (!this.running) { fail(403, "Pairing berakhir."); return; }
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ value: { deviceId: d.id, name: d.name, permissions: d.permissions } }));
            } catch (e) {
              if (!res.destroyed) fail(400, e instanceof Error ? e.message : "Pairing gagal");
            }
            return;
          }
          try {
            const raw = await readBody(req);
            let device: TrustedDevice | undefined;
            if (signed) {
              if (!this.trust) throw Error("Perangkat tepercaya tidak aktif.");
              device = this.trust.registry.authenticate({ ...signed, method: "POST", path: "/api" }, raw, viaOverlay ? "remote" : "lan");
            }
            const data = JSON.parse(raw);
            if (!this.running || (!device && !validToken(req.headers.authorization, this.token))) { fail(403, "Pairing berakhir."); return; }
            if (device) {
              const need = methodPermission(String(data?.method));
              if (!need || !this.trust!.registry.can(device, need)) throw Error("Perangkat ini tidak punya izin untuk operasi tersebut. Atur izin di PC.");
            }
            if (
              !["newChat", "chat", "transcribe", "tts", "stop", "mobileDashboard", "mobileFile", "mobileUpload", "syncPull", "syncWrite", "pcControl", "approvals", "approvalDecide", "handoffToPc", "handoffPull"].includes(
                data.method,
              )
            )
              throw Error("Operasi tidak diizinkan");
            if (data.method === "transcribe") {
              if (
                typeof data.input?.audio !== "string" ||
                data.input.audio.length > 16 * 1024 * 1024 ||
                !/^[A-Za-z0-9+/]*={0,2}$/.test(data.input.audio)
              )
                throw Error("Audio tidak valid");
              data.input = {
                bytes: new Uint8Array(Buffer.from(data.input.audio, "base64")),
                mime: data.input.mime,
              };
            }
            const value = await this.call(data.method, data.input, device, viaOverlay);
            if (!res.destroyed) {
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  value:
                    value instanceof Uint8Array
                      ? { audio: Buffer.from(value).toString("base64") }
                      : value,
                }),
              );
            }
          } catch (e) {
            if (!res.destroyed)
              fail(400, e instanceof Error ? e.message : "Operasi gagal");
          }
        },
      );
      this.server.requestTimeout = 20000;
      this.server.headersTimeout = 10000;
      this.server.maxConnections = 12;
      this.bootstrap = httpServer((req, res) => {
        if (
          req.method !== "GET" ||
          req.url !== "/abud-ca.crt" ||
          !privateAddress(req.socket.remoteAddress)
        ) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, {
          "Content-Type": "application/x-x509-ca-cert",
          "Content-Disposition": 'attachment; filename="abud-ca.crt"',
          "Cache-Control": "no-store",
        });
        res.end(new X509Certificate(tls.ca).raw);
      });
      this.bootstrap.maxConnections = 8;
      this.bootstrap.requestTimeout = 10000;
      await listen(this.server, 3210);
      await listen(this.bootstrap, 3211);
      this.running = true;
      return this.status();
    } catch (e) {
      await this.stop();
      throw e;
    } finally {
      this.starting = false;
    }
  }
  async stop() {
    if (this.stopping) return this.stopping;
    this.running = false;
    this.token = "";
    const server = this.server;
    const bootstrap = this.bootstrap;
    this.server = undefined;
    this.bootstrap = undefined;
    // Stop accepting connections before closing existing sockets. Await both
    // listeners so a new pairing cannot race an unfinished shutdown.
    const shutdown = Promise.all([
      closeListener(server),
      closeListener(bootstrap),
      Promise.resolve().then(() => this.cancel()),
    ]).then(() => undefined);
    this.stopping = shutdown;
    try {
      await shutdown;
    } finally {
      if (this.stopping === shutdown) this.stopping = undefined;
    }
  }
}
async function closeListener(server: Server | HttpServer | undefined) {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server.close((err?: Error) => {
      if (err && (err as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING")
        reject(err);
      else resolve();
    });
    server.closeAllConnections();
  });
}
async function readBody(req: IncomingMessage, limit = 17 * 1024 * 1024) {
  let size = 0;
  const parts: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Error("Permintaan terlalu besar");
    parts.push(chunk);
  }
  return Buffer.concat(parts).toString("utf8");
}
async function listen(server: Server | HttpServer, port: number) {
  await new Promise<void>((resolve, reject) => {
    const fail = (e: Error) => reject(e);
    server.once("error", fail);
    server.listen(port, "0.0.0.0", () => {
      server.removeListener("error", fail);
      resolve();
    });
  });
}
