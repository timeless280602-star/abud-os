/** HTTP framing for ABUD Connect signed requests (see trusted-devices.ts for the crypto). */
import type { IncomingHttpHeaders } from 'node:http';
import { sha256, type Permission, type SignedRequest } from './trusted-devices';

/** Least privilege: every remote method needs one explicit permission; unknown methods need an impossible one. */
const METHOD_PERMISSION: Record<string, Permission> = {
  newChat: 'chat', chat: 'chat', stop: 'chat', mobileDashboard: 'chat',
  transcribe: 'voice', tts: 'voice',
  mobileFile: 'files', mobileUpload: 'files',
  // Per-kind permission (memory / computer:tasks) is checked again by the PC.
  syncPull: 'chat', syncWrite: 'computer:tasks',
  pcControl: 'computer:control',
  // Guardian approvals from the phone: the same explicit permission as remote PC control.
  approvals: 'computer:control', approvalDecide: 'computer:control',
  // Handoff needs chat here; the PC also requires 'memory' because it reveals conversations.
  handoffToPc: 'chat', handoffPull: 'chat',
};
export const methodPermission = (m: string): Permission | undefined => (Object.hasOwn(METHOD_PERMISSION, m) ? METHOD_PERMISSION[m] : undefined);

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
/**
 * Parse the signature headers. Returns undefined when the request is not signed at all.
 * The body hash is recomputed by the registry from the received bytes, so a header cannot lie about it.
 */
export function signedHeaders(h: IncomingHttpHeaders): Omit<SignedRequest, 'method' | 'path'> | undefined {
  const deviceId = one(h['x-abud-device']), ts = one(h['x-abud-time']), nonce = one(h['x-abud-nonce']), signature = one(h['x-abud-signature']), bodySha256 = one(h['x-abud-body-sha256']);
  if (!deviceId && !signature) return undefined;
  if (!deviceId || !ts || !nonce || !signature || !bodySha256 || !/^\d{10,16}$/.test(ts) || deviceId.length > 64 || signature.length > 200 || !/^[0-9a-f]{64}$/.test(bodySha256)) {
    return { deviceId: deviceId ?? '', timestamp: NaN, nonce: '', bodySha256: '', signature: '' };
  }
  return { deviceId, timestamp: Number(ts), nonce, bodySha256, signature };
}
export { sha256 };
