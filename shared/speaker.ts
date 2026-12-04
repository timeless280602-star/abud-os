// RC30 (VOI-22): recognise the owner's voice. A voice print is the spread of the owner's MFCCs from a few
// enrolment clips; a new utterance is compared in those units. It is a convenience filter for hands-free mode
// (ignore other people talking in the room), never a security check: the owner PIN stays the lock.

const SR = 16000, FRAME = 400, HOP = 160, NFFT = 512, NMEL = 40, NCEP = 20;

function melFilters(): Float64Array[] {
  const hz2mel = (f: number) => 2595 * Math.log10(1 + f / 700), mel2hz = (m: number) => 700 * (10 ** (m / 2595) - 1);
  const lo = hz2mel(60), hi = hz2mel(7600), bins: number[] = [];
  for (let i = 0; i < NMEL + 2; i++) bins.push(Math.floor(((NFFT + 1) * mel2hz(lo + ((hi - lo) * i) / (NMEL + 1))) / SR));
  const fb: Float64Array[] = [];
  for (let m = 1; m <= NMEL; m++) {
    const row = new Float64Array(NFFT / 2 + 1), [a, b, c] = [bins[m - 1], bins[m], bins[m + 1]];
    for (let k = a; k < b; k++) row[k] = (k - a) / Math.max(1, b - a);
    for (let k = b; k < c; k++) row[k] = (c - k) / Math.max(1, c - b);
    fb.push(row);
  }
  return fb;
}
const FB = melFilters();
const HAMMING = Float64Array.from({ length: FRAME }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));

function fftPower(frame: Float64Array): Float64Array {
  const re = new Float64Array(NFFT), im = new Float64Array(NFFT);
  re.set(frame);
  for (let i = 1, j = 0; i < NFFT; i++) {
    let bit = NFFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
  }
  for (let len = 2; len <= NFFT; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < NFFT; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k + len / 2] = re[i + k] - ar; im[i + k + len / 2] = im[i + k] - ai;
        re[i + k] += ar; im[i + k] += ai;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  const p = new Float64Array(NFFT / 2 + 1);
  for (let k = 0; k <= NFFT / 2; k++) p[k] = (re[k] * re[k] + im[k] * im[k]) / NFFT;
  return p;
}

/** MFCC 1..19 of voiced 25 ms frames of 16 kHz mono audio (c0, the loudness, is dropped). */
export function voiceFrames(samples: Float32Array | number[]): number[][] {
  const n = samples.length;
  if (n < FRAME) return [];
  const x = new Float64Array(n);
  x[0] = samples[0];
  for (let i = 1; i < n; i++) x[i] = samples[i] - 0.97 * samples[i - 1];
  const rows: number[][] = [], energy: number[] = [];
  for (let s = 0; s + FRAME <= n; s += HOP) {
    const f = new Float64Array(FRAME);
    let mean = 0;
    for (let i = 0; i < FRAME; i++) mean += x[s + i];
    mean /= FRAME;
    let v = 0;
    for (let i = 0; i < FRAME; i++) { f[i] = x[s + i] * HAMMING[i]; v += (x[s + i] - mean) ** 2; }
    energy.push(Math.sqrt(v / FRAME));
    const p = fftPower(f);
    const logmel = FB.map((row) => { let e = 0; for (let k = 0; k < row.length; k++) e += row[k] * p[k]; return Math.log(Math.max(e, 1e-10)); });
    const c: number[] = [];
    for (let q = 1; q < NCEP; q++) { let sum = 0; for (let m = 0; m < NMEL; m++) sum += logmel[m] * Math.cos((Math.PI / NMEL) * (m + 0.5) * q); c.push(sum); }
    rows.push(c);
  }
  const sorted = energy.filter((e) => e > 0).sort((a, b) => a - b);
  const floor = Math.max(1e-4, 0.25 * (sorted[Math.floor(sorted.length / 2)] ?? 0));
  const voiced = rows.filter((_, i) => energy[i] > floor);
  return voiced.length >= 20 ? voiced : rows;
}

export type VoicePrint = { version: 1; center: number[]; scale: number[]; threshold: number; clips: number };

const meanOf = (rows: number[][]) => rows[0].map((_, j) => rows.reduce((s, r) => s + r[j], 0) / rows.length);
const distance = (rows: number[][], p: Pick<VoicePrint, 'center' | 'scale'>) => {
  const m = meanOf(rows);
  return Math.sqrt(m.reduce((s, v, j) => s + ((v - p.center[j]) / p.scale[j]) ** 2, 0) / m.length);
};

/** Builds the owner's voice print from 2–5 clips of a few seconds each. */
export function enrollVoice(clips: (Float32Array | number[])[]): VoicePrint {
  const per = clips.map(voiceFrames).filter((r) => r.length >= 50);
  if (per.length < 2) throw Error('Rekaman terlalu pendek atau terlalu pelan. Bicara 3–5 detik per contoh.');
  const all = per.flat(), center = meanOf(all);
  const scale = center.map((c, j) => Math.sqrt(all.reduce((s, r) => s + (r[j] - c) ** 2, 0) / all.length) + 1e-6);
  const own = per.map((r) => distance(r, { center, scale }));
  return { version: 1, center, scale, threshold: Math.min(1.2, Math.max(0.6, Math.max(...own) * 1.8)), clips: per.length };
}

/** Is this utterance the owner? `unknown` when it is too short to judge (the caller lets it through). */
export function matchVoice(samples: Float32Array | number[], print: VoicePrint): { verdict: 'owner' | 'other' | 'unknown'; distance: number } {
  const rows = voiceFrames(samples);
  if (rows.length < 40) return { verdict: 'unknown', distance: 0 };
  const d = distance(rows, print);
  return { verdict: d <= print.threshold ? 'owner' : 'other', distance: Math.round(d * 100) / 100 };
}

/** 16-bit PCM WAV bytes (what hands-free capture sends) back to float samples. */
export function wavSamples(bytes: Uint8Array): Float32Array {
  if (bytes.length < 44 || String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF') return new Float32Array(0);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = Math.floor((bytes.length - 44) / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(44 + i * 2, true) / 32768;
  return out;
}

export function isVoicePrint(v: unknown): v is VoicePrint {
  const p = v as VoicePrint;
  return !!p && p.version === 1 && Array.isArray(p.center) && Array.isArray(p.scale) && p.center.length === NCEP - 1 && p.scale.length === NCEP - 1
    && p.center.every(Number.isFinite) && p.scale.every((x) => Number.isFinite(x) && x > 0) && Number.isFinite(p.threshold) && p.threshold > 0;
}
