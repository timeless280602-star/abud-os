/**
 * 9Router: an OpenAI-compatible endpoint the owner runs (round-robin combo over free-tier models).
 * ABUD only builds the chat-completions URL from the owner's base URL. The API key travels only
 * to that URL, so plain http is accepted for this computer or the home network, never the internet.
 */
export const ROUTER_DEFAULT_URL = 'http://127.0.0.1:20128/v1';
export const ROUTER_DEFAULT_MODEL = 'Abud-Combo';

export const privateHost = (h: string) => {
  const host = h.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host === '::1' || host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.home.arpa')) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127);
};

/** Returns the chat-completions URL, or a plain reason why the base URL cannot be used. */
export function routerEndpoint(base: string): { url: string } | { error: string } {
  const raw = String(base ?? '').trim();
  if (!raw) return { error: 'URL 9Router belum diisi' };
  let u: URL;
  try { u = new URL(raw); } catch { return { error: 'URL 9Router tidak valid' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'URL 9Router harus diawali http:// atau https://' };
  if (u.username || u.password) return { error: 'URL 9Router tidak boleh berisi nama pengguna atau kata sandi; isi API key di kolomnya sendiri' };
  if (u.search || u.hash) return { error: 'URL 9Router tidak boleh berisi ? atau #' };
  if (u.protocol === 'http:' && !privateHost(u.hostname)) return { error: 'Alamat internet harus memakai https:// supaya API key tidak terkirim tanpa enkripsi' };
  const path = u.pathname.replace(/\/+$/, '');
  const full = /\/chat\/completions$/.test(path) ? path : /\/v1$/.test(path) ? path + '/chat/completions' : path + '/v1/chat/completions';
  return { url: u.origin + full };
}
