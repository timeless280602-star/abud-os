export interface MobileCapabilities {
  secure: boolean;
  microphone: boolean;
  webAudio: boolean;
  audioWorklet: boolean;
}
export function mobileMode(c: MobileCapabilities) {
  const voice = c.secure && c.microphone && c.webAudio && c.audioWorklet;
  const playback = c.secure && c.webAudio;
  const explanation = !c.secure
    ? "HTTPS belum dipercaya. Pasang dan verifikasi sertifikat ABUD; jangan abaikan peringatan browser."
    : voice
      ? "Chat dan suara tersedia. Ketuk tombol mikrofon untuk memberi izin mikrofon."
      : "Browser tidak mendukung perekaman suara ABUD. Gunakan chat teks atau Chrome/Safari terbaru.";
  return { voice, playback, explanation };
}
export async function tryUnlockAudio(enabled: boolean, unlock: () => Promise<void>) {
  if (!enabled) return false;
  try { await unlock(); return true; } catch { return false; }
}
