/**
 * ABUD Server: the optional Python backend (server/ in this repo) that adds pgvector memory,
 * a Redis cache, local inference (vLLM / transformers) and a model hub. The desktop app works
 * fully without it; when it is set, cross-chat recall gets real embeddings from it.
 * Same address rule as 9Router: plain http only for this computer, the home network or Tailscale.
 */
import { privateHost } from './router-config';

export const ABUD_SERVER_DEFAULT_URL = 'http://127.0.0.1:8765';

export function abudServerBase(base: string): { url: string } | { error: string } {
  const raw = String(base ?? '').trim();
  if (!raw) return { error: 'URL ABUD Server belum diisi' };
  let u: URL;
  try { u = new URL(raw); } catch { return { error: 'URL ABUD Server tidak valid' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'URL ABUD Server harus diawali http:// atau https://' };
  if (u.username || u.password) return { error: 'URL ABUD Server tidak boleh berisi nama pengguna atau kata sandi; isi token di kolomnya sendiri' };
  if (u.search || u.hash) return { error: 'URL ABUD Server tidak boleh berisi ? atau #' };
  if (u.protocol === 'http:' && !privateHost(u.hostname)) return { error: 'Alamat internet (VPS) harus memakai https:// supaya token tidak terkirim tanpa enkripsi' };
  const path = u.pathname.replace(/\/+$/, '').replace(/\/v1$/, '');
  return { url: u.origin + path };
}

/** The chat-completions base the owner can paste into the 9Router field to use the server as the chat brain. */
export const abudServerChatBase = (base: string) => base.replace(/\/+$/, '') + '/v1';
