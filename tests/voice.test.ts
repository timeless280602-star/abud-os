import { describe, it, expect } from "vitest";
import { TurnDetector, encodeWav, isPauseCommand } from "../src/voice";
const frame = (amplitude: number) => new Float32Array(1600).fill(amplitude); // 100 ms @ 16 kHz
function feed(d: TurnDetector, values: number[]) {
  const results: Float32Array[] = [];
  for (const n of values) {
    const result = d.push(frame(n));
    if (result) results.push(result);
  }
  return results;
}
describe("local turn detector", () => {
  it("never sends silence or low background noise", () => {
    const d = new TurnDetector(16000);
    expect(feed(d, Array(1000).fill(0.003))).toHaveLength(0);
  });
  it("rejects a brief click", () => {
    const d = new TurnDetector(16000);
    expect(feed(d, [0, 0, 0.2, ...Array(20).fill(0)])).toHaveLength(0);
  });
  it("retains pre-roll and waits until a complete silence interval", () => {
    const d = new TurnDetector(16000, 0.018, 1000);
    expect(
      feed(d, [0, 0, 0, 0.04, 0.04, 0.04, 0.04, 0.04, ...Array(9).fill(0)]),
    ).toHaveLength(0);
    const result = d.push(frame(0));
    expect(result).not.toBeNull();
    expect(result!.slice(0, 1600).every((x) => x === 0)).toBe(true);
    expect(result!.some((x) => x > 0.03)).toBe(true);
  });
  it("keeps a short pause within a sentence", () => {
    const d = new TurnDetector(16000, 0.018, 1100);
    const turns = feed(d, [
      ...Array(8).fill(0.05),
      ...Array(6).fill(0),
      ...Array(7).fill(0.05),
      ...Array(12).fill(0),
    ]);
    expect(turns).toHaveLength(1);
  });
  it("caps long utterances and can capture the next turn", () => {
    const d = new TurnDetector(16000);
    const turns = feed(d, Array(610).fill(0.05));
    expect(turns).toHaveLength(2);
    expect(turns.every((x) => x.length <= 16000 * 30.2)).toBe(true);
  });
  it("respects sensitivity", () => {
    expect(
      feed(new TurnDetector(16000, 0.06), [
        ...Array(8).fill(0.03),
        ...Array(15).fill(0),
      ]),
    ).toHaveLength(0);
    expect(
      feed(new TurnDetector(16000, 0.01), [
        ...Array(8).fill(0.03),
        ...Array(15).fill(0),
      ]),
    ).toHaveLength(1);
  });
});
describe("WAV capture format", () => {
  it("encodes 48 kHz input to bounded 16 kHz mono PCM with correct duration", () => {
    const wav = encodeWav(new Float32Array(48000).fill(0.5), 48000);
    const view = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
    expect(wav.length).toBe(32044);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getInt16(44, true)).toBeCloseTo(16383, 0);
  });
});
describe("spoken pause command", () => {
  it.each([
    "Bud, berhenti mendengarkan",
    "berhenti dengarkan dulu.",
    "ABUD stop dengerin",
    "gue lagi nggak mau ngobrol",
  ])("accepts %s", (t) => expect(isPauseCommand(t)).toBe(true));
  it("does not turn quoted or negated request into control", () => {
    expect(isPauseCommand("jangan berhenti mendengarkan")).toBe(false);
    expect(isPauseCommand("apa arti berhenti mendengarkan?")).toBe(false);
  });
});
