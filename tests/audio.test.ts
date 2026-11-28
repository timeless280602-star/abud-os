import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { AudioEngine } from "../src/audio";
const source = {
  buffer: null,
  onended: null as null | (() => void),
  connect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
};
class Context {
  state = "running";
  destination = {};
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {
    this.state = "closed";
  });
  decodeAudioData = vi.fn(async () => ({}));
  createBufferSource = () => source;
  createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
  createMediaStreamSource = () => ({ connect: vi.fn() });
  createAnalyser = () => ({
    fftSize: 128,
    frequencyBinCount: 64,
    getByteFrequencyData: (b: Uint8Array) => b.fill(0),
  });
}
class Recorder {
  static isTypeSupported = () => true;
  state = "inactive";
  onstop: (() => void) | null = null;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onerror: (() => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.onstop?.();
  }
}
const track = { stop: vi.fn(), onended: null as null | (() => void) };
const stream = { getTracks: () => [track] };
beforeEach(() => {
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal("MediaRecorder", Recorder);
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: vi.fn(async () => stream) },
  });
  source.start.mockClear();
  source.stop.mockClear();
  track.stop.mockClear();
});
afterEach(() => vi.unstubAllGlobals());
describe("audio lifecycle with mocked devices", () => {
  it("stop resolves playback and clears audio level", async () => {
    const level = vi.fn();
    const a = new AudioEngine(level);
    const playing = a.play(new Uint8Array([1]), 0.5, "");
    await vi.waitFor(() => expect(source.start).toHaveBeenCalledOnce());
    a.stop();
    await playing;
    expect(source.stop).toHaveBeenCalledOnce();
    expect(level).toHaveBeenLastCalledWith(Array(40).fill(0));
  });
  it("starting microphone interrupts current playback", async () => {
    const a = new AudioEngine(vi.fn());
    const playing = a.play(new Uint8Array([1]), 1, "");
    await vi.waitFor(() => expect(source.start).toHaveBeenCalledOnce());
    const ready = vi.fn();
    const recording = a.record("", ready);
    const cancelled = expect(recording).rejects.toThrow("Dibatalkan");
    await vi.waitFor(() => expect(ready).toHaveBeenCalledOnce());
    await playing;
    expect(source.stop).toHaveBeenCalled();
    a.stop();
    await cancelled;
    expect(track.stop).toHaveBeenCalled();
  });
  it("pending microphone permission cannot restart after cancellation", async () => {
    let resolve!: (s: unknown) => void;
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: () =>
          new Promise((r) => {
            resolve = r;
          }),
      },
    });
    const a = new AudioEngine(vi.fn());
    const ready = vi.fn();
    const recording = a.record("", ready);
    const cancelled = expect(recording).rejects.toThrow("Dibatalkan");
    a.stop();
    resolve(stream);
    await cancelled;
    expect(ready).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
  });
  it("surfaces microphone denied or missing", async () => {
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: async () => {
          throw new DOMException("Tidak ada mikrofon", "NotFoundError");
        },
      },
    });
    const a = new AudioEngine(vi.fn());
    await expect(a.record("", vi.fn())).rejects.toThrow("Tidak ada mikrofon");
  });
  it("rejects empty recording and releases device", async () => {
    const a = new AudioEngine(vi.fn());
    const ready = vi.fn();
    const p = a.record("", ready);
    const rejected = expect(p).rejects.toThrow("Rekaman terlalu pendek");
    await vi.waitFor(() => expect(ready).toHaveBeenCalledOnce());
    a.finishRecording();
    await rejected;
    expect(track.stop).toHaveBeenCalled();
    a.stop();
  });
});
