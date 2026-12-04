// RC30 (VOI-14, VOI-24): live words while the owner is still speaking. Every few seconds the audio recorded
// so far is transcribed by the same cloud STT (Groq Whisper) and shown as a subtitle. The final transcript is
// still made from the whole recording, so a partial can never change what ABUD acts on.

export type AudioClip = { bytes: Uint8Array; mime: string };
export type PartialSender = (clip: AudioClip) => Promise<string>;

export class LiveTranscriber {
  private inflight = false;
  private calls = 0;
  private last = 0;
  private stopped = false;
  private text = '';
  constructor(
    private send: PartialSender,
    private onText: (text: string) => void,
    private intervalMs = 2500,
    private maxCalls = 8,
    private now: () => number = () => Date.now(),
  ) { this.last = now(); }
  /** Called with a way to read the audio so far; sends only when due, idle, and under the per-turn cap. */
  offer(read: () => AudioClip | null | Promise<AudioClip | null>): boolean {
    if (this.stopped || this.inflight || this.calls >= this.maxCalls) return false;
    if (this.now() - this.last < this.intervalMs) return false;
    this.inflight = true; this.last = this.now();
    void Promise.resolve().then(read).then((clip) => {
      if (this.stopped || !clip || clip.bytes.length < 2000) return '';
      this.calls++;
      return this.send(clip);
    }).then((t) => {
      const clean = cleanPartial(t);
      if (!this.stopped && clean && clean !== this.text) { this.text = clean; this.onText(clean); }
    }).catch(() => { /* a missed partial only delays the subtitle */ }).finally(() => { this.inflight = false; });
    return true;
  }
  get current() { return this.text; }
  get used() { return this.calls; }
  stop() { this.stopped = true; }
}

/** Whisper sometimes returns filler on near-silence; those never become a subtitle. */
export function cleanPartial(raw: string): string {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!t || /^(?:\[.*\]|\(.*\)|terima kasih(?: telah menonton)?\.?|thank you(?: for watching)?\.?|\.+)$/i.test(t)) return '';
  return t.length > 400 ? '…' + t.slice(-399) : t;
}

/** Concatenate float frames (the hands-free detector keeps them per worklet message). */
export function joinFrames(frames: Float32Array[]): Float32Array {
  const out = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
  let at = 0;
  for (const f of frames) { out.set(f, at); at += f.length; }
  return out;
}
