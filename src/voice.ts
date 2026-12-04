/** Local energy VAD: retains a short pre-roll, rejects brief clicks and ends on silence.
 * This is turn detection, not speaker identification or a wake word model.
 */
export class TurnDetector {
  private pre: Float32Array[] = [];
  private frames: Float32Array[] = [];
  private preDuration = 0;
  private voiceDuration = 0;
  private silence = 0;
  private total = 0;
  private onset = 0;
  private active = false;
  constructor(
    private sampleRate: number,
    private threshold = 0.018,
    private silenceMs = 1100,
    /** Optional live floor (e.g. echo-aware while ABUD speaks); the effective threshold is max(threshold, dynamic()). */
    private dynamicThreshold?: () => number,
  ) {}
  get speaking() {
    return this.active;
  }
  /** RC30: the speech captured so far in the current turn (null when nobody is speaking). */
  snapshot(): Float32Array | null {
    if (!this.active || !this.frames.length) return null;
    const out = new Float32Array(this.frames.reduce((n, f) => n + f.length, 0));
    let at = 0;
    for (const f of this.frames) { out.set(f, at); at += f.length; }
    return out;
  }
  /** Voiced audio (ms) that had accumulated when the turn started: detection lags true onset by this much. */
  get onsetLagMs() {
    return this.voiceDuration;
  }
  push(frame: Float32Array): Float32Array | null {
    const ms = (frame.length / this.sampleRate) * 1000;
    const rms = Math.sqrt(
      frame.reduce((sum, x) => sum + x * x, 0) / frame.length,
    );
    const dyn = this.dynamicThreshold?.();
    const limit = Number.isFinite(dyn) ? Math.max(this.threshold, dyn as number) : this.threshold;
    const voiced = rms >= limit;
    if (!this.active) {
      this.pre.push(frame);
      this.preDuration += ms;
      while (this.preDuration > 420 && this.pre.length > 1) {
        this.preDuration -= (this.pre.shift()!.length / this.sampleRate) * 1000;
      }
      this.onset = voiced ? this.onset + ms : 0;
      if (this.onset < 100) return null;
      this.active = true;
      this.frames = this.pre;
      this.pre = [];
      this.total = this.preDuration;
      this.preDuration = 0;
      this.voiceDuration = this.onset;
      this.silence = 0;
      return null;
    }
    this.frames.push(frame);
    this.total += ms;
    if (voiced) {
      this.voiceDuration += ms;
      this.silence = 0;
    } else this.silence += ms;
    if (this.silence < this.silenceMs && this.total < 30000) return null;
    const accepted = this.voiceDuration >= 180;
    const frames = this.frames;
    this.frames = [];
    this.active = false;
    this.onset = 0;
    this.total = 0;
    this.silence = 0;
    this.voiceDuration = 0;
    if (!accepted) return null;
    const output = new Float32Array(
      frames.reduce((sum, f) => sum + f.length, 0),
    );
    let at = 0;
    for (const f of frames) {
      output.set(f, at);
      at += f.length;
    }
    return output;
  }
}
export function encodeWav(samples: Float32Array, sampleRate: number) {
  // Downsample mono PCM to 16 kHz by averaging input intervals, preserving duration.
  const rate = 16000;
  const ratio = sampleRate / rate;
  const size = Math.floor(samples.length / ratio);
  const buffer = new ArrayBuffer(44 + size * 2);
  const view = new DataView(buffer);
  const str = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++)
      view.setUint8(offset + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  view.setUint32(4, 36 + size * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, size * 2, true);
  for (let i = 0; i < size; i++) {
    const start = Math.floor(i * ratio),
      end = Math.min(
        samples.length,
        Math.max(start + 1, Math.floor((i + 1) * ratio)),
      );
    let value = 0;
    for (let j = start; j < end; j++) value += samples[j];
    value = Math.max(-1, Math.min(1, value / (end - start)));
    view.setInt16(44 + i * 2, value < 0 ? value * 32768 : value * 32767, true);
  }
  return new Uint8Array(buffer);
}
export class HandsFreeCapture {
  private epoch = 0;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private reject: ((e: Error) => void) | null = null;
  constructor(private level: (bins: number[]) => void) {}
  stop() {
    this.epoch++;
    this.reject?.(Error("Dibatalkan"));
    this.reject = null;
    this.release();
  }
  private release() {
    this.worklet?.disconnect();
    if (this.worklet) this.worklet.port.onmessage = null;
    this.worklet = null;
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stream = null;
    void this.context?.close().catch(() => {});
    this.context = null;
    this.level(Array(40).fill(0));
  }
  async listen(
    device: string,
    threshold: number,
    silenceMs: number,
    onReady: () => void,
    onSpeechStart?: (lagMs: number) => void,
    dynamicThreshold?: () => number,
    onPartial?: (read: () => { bytes: Uint8Array; mime: "audio/wav" } | null) => void,
  ): Promise<{ bytes: Uint8Array; mime: "audio/wav" }> {
    this.stop();
    const epoch = this.epoch;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: device ? { exact: device } : undefined,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (epoch !== this.epoch) {
        stream.getTracks().forEach((t) => t.stop());
        throw Error("Dibatalkan");
      }
      this.stream = stream;
      const c = new AudioContext();
      this.context = c;
      // Relative to index.html; Vite copies this worklet from public/ into dist/.
      await c.audioWorklet.addModule(
        new URL("./voice-capture.js", location.href).href,
      );
      if (epoch !== this.epoch) throw Error("Dibatalkan");
      await c.resume();
      if (epoch !== this.epoch) throw Error("Dibatalkan");
      const node = new AudioWorkletNode(c, "abud-voice-capture");
      this.worklet = node;
      c.createMediaStreamSource(stream).connect(node);
      const gain = c.createGain();
      gain.gain.value = 0;
      node.connect(gain);
      gain.connect(c.destination);
      return await new Promise((resolve, reject) => {
        this.reject = reject;
        const detector = new TurnDetector(c.sampleRate, threshold, silenceMs, dynamicThreshold);
        const fail = () => {
          if (epoch !== this.epoch) return;
          this.reject = null;
          this.release();
          reject(
            Error(
              "Mikrofon terputus. Pilih perangkat lalu mulai mendengarkan lagi.",
            ),
          );
        };
        stream.getTracks().forEach((t) => (t.onended = fail));
        node.onprocessorerror = fail;
        node.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (epoch !== this.epoch) return;
          const frame = event.data;
          const rms = Math.sqrt(
            frame.reduce((sum, x) => sum + x * x, 0) / frame.length,
          );
          this.level(
            Array.from(
              { length: 40 },
              (_, i) =>
                Math.min(1, rms * 10) *
                (0.5 +
                  Math.abs(frame[Math.floor((i / 40) * frame.length)]) * 0.5),
            ),
          );
          const wasSpeaking = detector.speaking;
          const utterance = detector.push(frame);
          if (!wasSpeaking && detector.speaking) onSpeechStart?.(detector.onsetLagMs);
          if (detector.speaking && onPartial) onPartial(() => { const a = detector.snapshot(); return a ? { bytes: encodeWav(a, c.sampleRate), mime: "audio/wav" } : null; });
          if (utterance) {
            const bytes = encodeWav(utterance, c.sampleRate);
            this.reject = null;
            this.release();
            resolve({ bytes, mime: "audio/wav" });
          }
        };
        onReady();
      });
    } catch (error) {
      if (epoch === this.epoch) this.release();
      throw error;
    }
  }
}
export function isPauseCommand(text: string) {
  return /^(?:(?:abud|bud)[,\s]+)?(?:berhenti (?:mendengarkan|dengarkan)|stop (?:dengerin|mendengarkan)|jangan dengerin dulu|gue (?:lagi )?nggak mau ngobrol)(?: dulu)?[.!?]*$/i.test(
    text.trim(),
  );
}

/** A short-lived transcript echo guard. Not acoustic echo cancellation or speaker ID.
 * Only compares speech that started during playback or its acoustic tail.
 */
export class PlaybackEchoGuard {
  private recent: { words: string[]; start: number; end: number }[] = [];
  private static words(text: string) {
    return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  }
  begin(text: string, now: number) {
    this.recent.push({ words: PlaybackEchoGuard.words(text).slice(0, 300), start: now, end: Infinity });
    this.recent = this.recent.slice(-4);
  }
  end(now: number) {
    const last = this.recent.at(-1);
    if (last && last.end === Infinity) last.end = now;
  }
  clear() { this.recent = []; }
  matches(text: string, onset: number) {
    const words = PlaybackEchoGuard.words(text);
    if (words.length < 3 || words.length > 300 || !Number.isFinite(onset)) return false;
    return this.recent.some(({words: spoken, start, end}) => {
      if (onset < start || onset > end + 1500) return false;
      // Short phrases need a complete match; longer excerpts must be contiguous.
      // Never drop single-word acknowledgments or a sentence with new words.
      if (words.length < 5 && words.length !== spoken.length) return false;
      return spoken.some((_, i) => words.every((word, j) => spoken[i + j] === word));
    });
  }
}
