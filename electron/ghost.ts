/**
 * GHOST MODE (roadmap, CORTEX module): one switch that keeps ABUD on this computer and the home network.
 * While it is on, ABUD's own network calls to the internet are refused before they leave (fetch, page
 * loads in ABUD windows, opening web links), cloud chat (9Router/Groq) is off, web tools are hidden from
 * the AI, and SENTINEL only checks sites on the local network. Local AI (Ollama on this PC or the LAN)
 * keeps working. It cannot stop other programs (for example Ollama downloading a model itself).
 */
import { normalizeCommand } from '../shared/colloquial';
export const GHOST_ERROR = 'Mode Hantu aktif: ABUD tidak terhubung ke internet. Matikan dengan "matikan mode hantu".';

/** Loopback, private ranges (RFC 1918, link-local, CGNAT is NOT included), ULA/link-local IPv6 and .local names. */
export function isLocalHost(raw: string): boolean {
  const h = String(raw ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h) return false;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.home.arpa')) return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([v4[1], v4[2], v4[3], v4[4]].some((x) => Number(x) > 255)) return false;
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || h === '0.0.0.0';
  }
  if (h.includes(':')) {
    if (h === '::1' || h === '::') return true;
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(h);
    if (mapped) return isLocalHost(mapped[1]);
    return /^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h);
  }
  return false;
}

/** Whether a URL may be reached while Ghost Mode is on. Non-network schemes (file:, data:, devtools:) are local. */
export function ghostAllows(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (!['http:', 'https:', 'ws:', 'wss:', 'ftp:'].includes(u.protocol)) return true;
  return isLocalHost(u.hostname);
}

const urlOf = (input: unknown): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input && typeof input === 'object' && 'url' in input ? String((input as { url: unknown }).url) : String(input));

/** Wraps globalThis.fetch once; the check runs on every call, so turning the switch off takes effect at once. */
export function installGhostFetch(isOn: () => boolean, g: { fetch: typeof fetch } = globalThis): void {
  const marker = g.fetch as typeof fetch & { __abudGhost?: true };
  if (marker.__abudGhost) return;
  const original = g.fetch.bind(g);
  const wrapped = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    if (isOn() && !ghostAllows(urlOf(input))) return Promise.reject(Object.assign(new Error(GHOST_ERROR), { code: 'ABUD_GHOST' }));
    return original(input, init);
  }) as typeof fetch & { __abudGhost?: true };
  wrapped.__abudGhost = true;
  g.fetch = wrapped;
}

/** "mode hantu", "aktifkan mode hantu", "matikan mode hantu", "status mode hantu", "ghost mode on/off". */
export function ghostCommand(raw: string): 'on' | 'off' | 'status' | undefined {
  const t = normalizeCommand(raw).toLowerCase();
  if (/^(?:putuskan|matikan)\s+(?:koneksi\s+)?internet(?:\s+(?:abud|kamu))?$|^(?:abud\s+|kamu\s+)?jangan\s+(?:pakai|memakai|akses|konek(?:\s+ke)?)\s+internet$|^(?:offline|tanpa\s+internet)(?:\s+saja)?$/.test(t)) return 'on';
  if (/^(?:nyalakan|sambungkan|boleh\s+pakai)\s+(?:lagi\s+)?internet(?:\s+lagi)?$/.test(t)) return 'off';
  const name = '(?:mode\\s+hantu|ghost\\s*mode|mode\\s+ghost|mode\\s+offline|mode\\s+tanpa\\s+internet)';
  if (new RegExp(`^(?:status|cek)\\s+${name}$`).test(t)) return 'status';
  if (new RegExp(`^(?:matikan|nonaktifkan|keluar(?:\\s+dari)?|stop|off)\\s+${name}$|^${name}\\s+(?:off|mati)$`).test(t)) return 'off';
  if (new RegExp(`^(?:(?:aktifkan|nyalakan|masuk(?:\\s+ke)?|pakai|on)\\s+)?${name}(?:\\s+(?:on|aktif|dong|ya))?$`).test(t)) return 'on';
  return undefined;
}
