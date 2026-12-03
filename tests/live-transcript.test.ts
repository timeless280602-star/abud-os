import { describe, expect, it } from 'vitest';
import { LiveTranscriber, cleanPartial } from '../src/live-transcript';
import { TurnDetector } from '../src/voice';

const clip = { bytes: new Uint8Array(4000), mime: 'audio/wav' };
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('RC30 live subtitle (VOI-14, VOI-24)', () => {
  it('sends only when due, one at a time, and under the cap', async () => {
    let t = 0; const sent: number[] = []; const shown: string[] = [];
    const live = new LiveTranscriber(async () => { sent.push(t); return 'halo ' + sent.length; }, (x) => shown.push(x), 2500, 2, () => t);
    expect(live.offer(() => clip)).toBe(false); // not due yet
    t = 2600; expect(live.offer(() => clip)).toBe(true);
    expect(live.offer(() => clip)).toBe(false); // in flight
    await tick(); await tick(); await tick();
    t = 5200; expect(live.offer(() => clip)).toBe(true); await tick(); await tick(); await tick();
    t = 9000; expect(live.offer(() => clip)).toBe(false); // cap of 2 reached
    expect(shown).toEqual(['halo 1', 'halo 2']);
    expect(live.used).toBe(2);
  });
  it('ignores tiny clips, failures, filler and text after stop', async () => {
    let t = 3000; const shown: string[] = [];
    const live = new LiveTranscriber(async () => 'Terima kasih telah menonton.', (x) => shown.push(x), 2500, 8, () => t);
    t = 6000; live.offer(() => ({ bytes: new Uint8Array(10), mime: 'audio/wav' })); await tick(); await tick();
    t = 9000; live.offer(async () => clip); await tick(); await tick(); await tick();
    expect(shown).toEqual([]);
    const fail = new LiveTranscriber(async () => { throw Error('429'); }, (x) => shown.push(x), 0, 8, () => 1);
    fail.offer(() => clip); await tick(); await tick(); await tick();
    expect(fail.offer(() => clip)).toBe(true);
    expect(cleanPartial('  buka   spotify ')).toBe('buka spotify');
    expect(cleanPartial('[musik]')).toBe('');
    expect(cleanPartial('x'.repeat(500))).toHaveLength(400);
  });
  it('the turn detector exposes the speech captured so far', () => {
    const d = new TurnDetector(16000, 0.01, 1000);
    const loud = new Float32Array(1600).fill(0.2);
    expect(d.snapshot()).toBeNull();
    d.push(loud); d.push(loud);
    expect(d.speaking).toBe(true);
    d.push(loud);
    expect(d.snapshot()!.length).toBeGreaterThanOrEqual(1600 * 2);
  });
});
