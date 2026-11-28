// 512 samples ≈ 10.7 ms at 48 kHz, so barge-in onset is detected in ~100 ms instead of ~130+ ms.
const FRAME = 512;
// Runs locally in the audio rendering thread. No network or disk access.
class VoiceCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(FRAME);
    this.offset = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (input)
      for (let i = 0; i < input.length; i++) {
        this.frame[this.offset++] = input[i];
        if (this.offset === this.frame.length) {
          this.port.postMessage(this.frame, [this.frame.buffer]);
          this.frame = new Float32Array(FRAME);
          this.offset = 0;
        }
      }
    // Outputs remain silent; the microphone is never monitored through speakers.
    return true;
  }
}
registerProcessor("abud-voice-capture", VoiceCaptureProcessor);
