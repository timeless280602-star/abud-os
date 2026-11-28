import { expect, it } from "vitest";
import { mobileMode, tryUnlockAudio } from "../src/mobile-capabilities";
const complete = { secure: true, microphone: true, webAudio: true, audioWorklet: true };
it("supports voice and playback in a capable secure mobile browser", () => {
  expect(mobileMode(complete)).toMatchObject({ voice: true, playback: true });
});
it("rejects voice and playback without trusted context", () => {
  expect(mobileMode({ ...complete, secure: false })).toMatchObject({ voice: false, playback: false });
});
it("preserves playback when microphone or worklet is unavailable", () => {
  for (const key of ["microphone", "audioWorklet"] as const)
    expect(mobileMode({ ...complete, [key]: false })).toMatchObject({ voice: false, playback: true });
});
it("preserves text-only mode without Web Audio", () => {
  expect(mobileMode({ ...complete, webAudio: false })).toMatchObject({ voice: false, playback: false });
});
it("does not attempt audio when disabled, tolerates blocked audio, and reports success", async () => {
  let calls = 0;
  expect(await tryUnlockAudio(false, async () => { calls++; })).toBe(false);
  expect(calls).toBe(0);
  expect(await tryUnlockAudio(true, async () => { throw Error("blocked"); })).toBe(false);
  expect(await tryUnlockAudio(true, async () => {})).toBe(true);
});
