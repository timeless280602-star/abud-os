export function speechChunks(text: string) {
  const clean = text
    .replace(/<think\b[^>]*>[\s\S]*?(?:<\/think\s*>|$)/gi, " ")
    .replace(/<\/think\s*>/gi, " ")
    .replace(/```[\s\S]*?```/g, " Bagian kode tersedia di layar. ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`>~]/g, "")
    .trim();
  const result: string[] = [];
  let pending = "";
  for (const sentence of clean.match(/[^.!?\n]+[.!?\n]*/g) ?? []) {
    if ((pending + sentence).length > 900 && pending) {
      result.push(pending.trim());
      pending = "";
    }
    pending += sentence;
    while (pending.length > 900) {
      let split = pending.lastIndexOf(" ", 900);
      if (split < 1) split = 900;
      result.push(pending.slice(0, split));
      pending = pending.slice(split);
    }
  }
  if (pending.trim()) result.push(pending.trim());
  return result;
}
export class AudioEngine {
  private context: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private frame = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private playbackDone: (() => void) | null = null;
  private recordingReject: ((e: Error) => void) | null = null;
  private epoch = 0;
  private out: AnalyserNode | null = null;
  private outBuf: Float32Array<ArrayBuffer> | null = null;
  constructor(private level: (bins: number[]) => void) {}
  async unlock() {
    await this.ctx();
  }
  private async ctx(output = "") {
    if (!this.context || this.context.state === "closed")
      this.context = new AudioContext();
    const c = this.context as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (c.setSinkId) await c.setSinkId(output || "");
    else if (output) throw Error("Pemilihan output tidak didukung");
    await c.resume();
    return c;
  }
  private analyse(source: AudioNode, c: AudioContext) {
    const analyser = c.createAnalyser();
    analyser.fftSize = 128;
    source.connect(analyser);
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const draw = () => {
      analyser.getByteFrequencyData(bins);
      this.level(Array.from(bins.slice(0, 40), (x) => x / 255));
      this.frame = requestAnimationFrame(draw);
    };
    draw();
  }
  /** RMS of ABUD's own playback right now (0 when silent). Used for the echo-aware barge-in gate. */
  outputRms(): number {
    const a = this.out;
    if (!a || !this.source) return 0;
    if (!this.outBuf || this.outBuf.length !== a.fftSize) this.outBuf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(this.outBuf);
    let sum = 0;
    for (let i = 0; i < this.outBuf.length; i++) sum += this.outBuf[i] * this.outBuf[i];
    const rms = Math.sqrt(sum / this.outBuf.length);
    return Number.isFinite(rms) ? rms : 0;
  }
  stop() {
    this.epoch++;
    this.out = null;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
    }
    this.source = null;
    this.playbackDone?.();
    this.playbackDone = null;
    if (this.recorder?.state === "recording") {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.recorder = null;
    this.recordingReject?.(Error("Dibatalkan"));
    this.recordingReject = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.level(Array(40).fill(0));
    void this.context?.close().catch(() => {});
    this.context = null;
  }
  finishRecording() {
    if (this.recorder?.state === "recording") this.recorder.stop();
  }
  async record(
    device: string,
    onReady: () => void,
    onPartial?: (read: () => Promise<{ bytes: Uint8Array; mime: string } | null>) => void,
  ): Promise<{
    bytes: Uint8Array;
    mime: "audio/webm" | "audio/ogg" | "audio/mp4";
  }> {
    this.stop();
    const epoch = this.epoch;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: device ? { exact: device } : undefined,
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
    let c: AudioContext;
    try {
      c = await this.ctx();
    } catch (error) {
      this.stop();
      throw error;
    }
    if (epoch !== this.epoch) {
      stream.getTracks().forEach((t) => t.stop());
      throw Error("Dibatalkan");
    }
    this.analyse(c.createMediaStreamSource(stream), c);
    const mime = (["audio/webm", "audio/ogg", "audio/mp4"] as const).find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
    if (!mime) {
      this.stop();
      throw Error("Format perekaman tidak didukung");
    }
    return new Promise((resolve, reject) => {
      this.recordingReject = reject;
      const chunks: Blob[] = [];
      const start = performance.now();
      let size = 0;
      const r = new MediaRecorder(stream, { mimeType: mime });
      this.recorder = r;
      r.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.push(e.data);
          size += e.data.size;
          if (size > 12 * 1024 * 1024) this.finishRecording();
          // RC30: the WebM/Ogg stream from the start is a valid file, so the audio so far can be transcribed live.
          if (onPartial && r.state === "recording") {
            const parts = chunks.slice();
            onPartial(async () => ({ bytes: new Uint8Array(await new Blob(parts, { type: mime }).arrayBuffer()), mime }));
          }
        }
      };
      r.onerror = () => {
        this.stop();
        reject(Error("Mikrofon terputus atau gagal merekam"));
      };
      stream.getTracks().forEach((t) => {
        t.onended = () => {
          this.stop();
          reject(Error("Perangkat mikrofon terputus"));
        };
      });
      r.onstop = async () => {
        clearTimeout(this.timer);
        cancelAnimationFrame(this.frame);
        stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
        this.recorder = null;
        this.recordingReject = null;
        this.level(Array(40).fill(0));
        void c.close().catch(() => {});
        if (this.context === c) this.context = null;
        if (performance.now() - start < 350 || size < 100) {
          reject(Error("Rekaman terlalu pendek. Tahan tombol sambil bicara."));
          return;
        }
        const bytes = new Uint8Array(
          await new Blob(chunks, { type: mime }).arrayBuffer(),
        );
        resolve({ bytes, mime });
      };
      r.start(200);
      this.timer = setTimeout(() => r.state === "recording" && r.stop(), 60000);
      onReady();
    });
  }
  async play(bytes: Uint8Array, volume: number, output: string, onStart?: () => void) {
    const epoch = this.epoch;
    const c = await this.ctx(output);
    if (epoch !== this.epoch) return;
    const buffer = await c.decodeAudioData(Uint8Array.from(bytes).buffer);
    if (epoch !== this.epoch) return;
    const source = c.createBufferSource();
    source.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(c.destination);
    this.analyse(gain, c);
    const out = c.createAnalyser();
    out.fftSize = 1024;
    gain.connect(out);
    this.out = out;
    this.source = source;
    await new Promise<void>((resolve) => {
      this.playbackDone = resolve;
      source.onended = () => {
        cancelAnimationFrame(this.frame);
        this.level(Array(40).fill(0));
        this.source = null;
        this.out = null;
        this.playbackDone = null;
        resolve();
      };
      source.start();
      onStart?.();
    });
  }
}
