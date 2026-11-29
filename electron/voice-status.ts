// Which voice engine actually spoke, and why it did not. Never switches engine: it only reports.
import { ProviderError } from './providers';
import { FREE_FISH_MODEL, ORIGINAL_FISH_MODEL, type FishVoiceProfile } from './free-voice';

/** Fish Audio's changelog: s2.1-pro-free is free through 30 Nov 2026 (end of day UTC). */
export const FREE_FISH_UNTIL = Date.parse('2026-12-01T00:00:00Z');

export type VoiceEngine = { kind: 'fish' | 'local'; model: string; label: string; paid: boolean };
export type VoiceOutcome = { ok: boolean; at: string; ms: number; engine: VoiceEngine; reason?: string };

export function activeVoiceEngine(p: { fishFreeVoice: boolean; fishVoiceProfile: FishVoiceProfile }, platform: string = process.platform): VoiceEngine {
  if (!p.fishFreeVoice) return { kind: 'local', model: platform === 'darwin' ? 'say' : platform === 'win32' ? 'sapi' : 'unavailable', label: 'Suara lokal perangkat', paid: false };
  if (p.fishVoiceProfile === 'original') return { kind: 'fish', model: ORIGINAL_FISH_MODEL, label: 'Original · Drama 3 (kredit akun Fish)', paid: true };
  return { kind: 'fish', model: FREE_FISH_MODEL, label: 'Free · S2.1 Pro Free', paid: false };
}

/** Plain-language reason for a Fish failure. It names what to do and never suggests another paid model silently. */
export function fishFailureReason(e: unknown, engine: VoiceEngine, now = Date.now()): string {
  const free = engine.model === FREE_FISH_MODEL;
  const expired = free && now >= FREE_FISH_UNTIL;
  const tail = ' ABUD tidak beralih ke model lain secara otomatis.';
  if (e instanceof ProviderError) {
    if (e.status === 401 || e.status === 403) return 'Fish Audio menolak API key. Periksa key di Settings → Suara.' + tail;
    if (e.status === 402) return (free ? 'Fish Audio meminta pembayaran untuk model gratis' + (expired ? ' (masa gratis s2.1-pro-free berakhir 30 Nov 2026)' : '') + '.' : 'Kredit Fish Audio untuk Drama 3 habis atau tidak cukup.') + ' Pilih profil lain atau matikan Fish untuk memakai suara lokal.' + tail;
    if (e.status === 404 || e.status === 400 || e.status === 422) return (free ? `Model ${FREE_FISH_MODEL} tidak diterima Fish Audio` + (expired ? ' (masa gratisnya berakhir 30 Nov 2026)' : '') : `Model ${engine.model} atau Voice ID tidak diterima Fish Audio`) + '. Periksa Voice ID atau pilih profil lain.' + tail;
    if (e.status === 429) return `Batas Fish Audio tercapai; coba lagi setelah ${Math.ceil(e.retryAfterMs / 1000)} detik.` + tail;
    if (e.status >= 500) return 'Layanan Fish Audio sedang bermasalah.' + tail;
  }
  const msg = e instanceof Error ? e.message : String(e);
  return (msg || 'Suara gagal.') + (engine.kind === 'fish' ? tail : '');
}

export class VoiceStatus {
  last?: VoiceOutcome;
  constructor(private clock = Date.now) {}
  ok(engine: VoiceEngine, ms: number) { this.last = { ok: true, at: new Date(this.clock()).toISOString(), ms: Math.max(0, Math.round(ms)), engine }; }
  fail(engine: VoiceEngine, ms: number, reason: string) { this.last = { ok: false, at: new Date(this.clock()).toISOString(), ms: Math.max(0, Math.round(ms)), engine, reason: reason.slice(0, 400) }; }
  view(p: { fishFreeVoice: boolean; fishVoiceProfile: FishVoiceProfile }, platform: string = process.platform) {
    const engine = activeVoiceEngine(p, platform);
    const warning = engine.model === FREE_FISH_MODEL && this.clock() >= FREE_FISH_UNTIL - 3 * 86400000
      ? (this.clock() >= FREE_FISH_UNTIL ? 'Masa gratis s2.1-pro-free di Fish Audio berakhir 30 Nov 2026. Jika Fish menolak, pilih Original (kredit) atau matikan Fish untuk suara lokal.' : 'Fish Audio menyatakan s2.1-pro-free gratis hanya sampai 30 Nov 2026.')
      : '';
    return { engine, last: this.last, warning };
  }
}
