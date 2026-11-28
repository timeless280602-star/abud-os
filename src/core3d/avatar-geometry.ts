/**
 * Procedural masculine holographic bust (point cloud). Original geometry, no third-party asset.
 * Mature, angular male proportions: broad squared jaw, defined chin, brow ridge, straight nose,
 * high cheekbones, strong neck and shoulder line. Deterministic for a given seed.
 */
export interface AvatarCloud { positions: Float32Array; jaw: Float32Array; seed: Float32Array; edge: Float32Array; count: number }

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));

/** Radius of the head surface along a unit direction (x right, y up, z toward viewer). */
export function headRadius(x: number, y: number, z: number): number {
  // base: slightly long skull, wider at temples, narrower front-to-back at the face
  let r = 1 / Math.sqrt((x / 0.72) ** 2 + (y / 1.0) ** 2 + (z / (z > 0 ? 0.9 : 0.98)) ** 2);
  // flatter crown and temples so the skull is not an egg
  r *= 1 - 0.06 * smooth(0.55, 0.95, y);
  const front = smooth(-0.1, 0.5, z);
  // squared, broad jaw: flatten sides in the lower face and keep width
  const lower = smooth(-0.15, -0.75, y);
  r *= 1 + 0.12 * lower * smooth(0.25, 0.8, Math.abs(x)) - 0.12 * lower * smooth(0.2, -0.6, z);
  // chin: forward, squared
  r += 0.1 * front * bump(x, y, 0, -0.82, 0.32, 0.12);
  // brow ridge
  r += 0.08 * front * bump(x, y, 0, 0.2, 0.6, 0.07);
  // eye sockets
  r -= 0.1 * front * (bump(x, y, 0.3, 0.07, 0.15, 0.08) + bump(x, y, -0.3, 0.07, 0.15, 0.08));
  // nose bridge and tip
  r += 0.24 * front * bump(x, y, 0, -0.15, 0.09, 0.26) + 0.09 * front * bump(x, y, 0, -0.34, 0.13, 0.07);
  // cheekbones
  r += 0.05 * front * (bump(x, y, 0.5, -0.08, 0.17, 0.12) + bump(x, y, -0.5, -0.08, 0.17, 0.12));
  // mouth line and lips
  r -= 0.025 * front * bump(x, y, 0, -0.52, 0.22, 0.025);
  r += 0.02 * front * bump(x, y, 0, -0.47, 0.18, 0.04) + 0.018 * front * bump(x, y, 0, -0.58, 0.16, 0.04);
  // ears
  r += 0.09 * (bump(z, y, -0.02, 0.0, 0.12, 0.2)) * smooth(0.6, 0.9, Math.abs(x));
  return r;
}

export function buildAvatar(total: number, seedValue = 7): AvatarCloud {
  const rand = rng(seedValue);
  const positions = new Float32Array(total * 3), jaw = new Float32Array(total), seed = new Float32Array(total), edge = new Float32Array(total);
  let n = 0;
  const push = (x: number, y: number, z: number, j: number, e: number) => { if (n >= total) return; positions.set([x, y, z], n * 3); jaw[n] = j; seed[n] = rand(); edge[n] = e; n++; };
  const headPoints = Math.floor(total * 0.7), neckPoints = Math.floor(total * 0.1);
  // head surface: biased toward the face (front hemisphere) and contour slices
  for (let i = 0; n < headPoints && i < headPoints * 4; i++) {
    const u = rand() * 2 - 1, phi = rand() * Math.PI * 2;
    let x = Math.sqrt(1 - u * u) * Math.cos(phi), y = u, z = Math.sqrt(1 - u * u) * Math.sin(phi);
    if (z < 0 && rand() < 0.55) continue; // fewer points on the back
    const slice = rand() < 0.3; // horizontal contour lines read as "scan" structure
    if (slice) y = Math.round(y * 22) / 22;
    const len = Math.hypot(x, y, z) || 1; x /= len; y /= len; z /= len;
    if (y < -0.97) continue;
    const r = headRadius(x, y, z);
    const px = x * r, py = y * r * 1.08 + 0.15, pz = z * r;
    const jawW = smooth(-0.45, -0.62, y) * smooth(0.1, 0.55, z) * (1 - smooth(0.45, 0.75, Math.abs(x)));
    const ridge = Math.max(bump(x, y, 0, 0.2, 0.6, 0.05), bump(x, y, 0, -0.15, 0.05, 0.25), bump(x, y, 0, -0.52, 0.22, 0.02)) * smooth(0, 0.5, z);
    push(px, py, pz, jawW, Math.min(1, ridge * 1.5 + (slice ? 0.25 : 0)));
  }
  // eye glints
  for (const sx of [-0.3, 0.3]) for (let k = 0; k < 18; k++) push(sx + (rand() - 0.5) * 0.05, 0.22 + (rand() - 0.5) * 0.03, 0.74 + rand() * 0.03, 0, 1);
  // neck: strong cylinder
  for (let i = 0; i < neckPoints; i++) {
    const a = rand() * Math.PI * 2, h = rand();
    const r = 0.44 + 0.32 * h * h; // flares into the trapezius instead of a straight stick
    if (Math.sin(a) < -0.3 && rand() < 0.6) continue;
    push(Math.cos(a) * r, -0.85 - h * 0.6, Math.sin(a) * r * 0.85, 0, 0.1);
  }
  // shoulders and upper chest: broad trapezoid surface with collar lines
  while (n < total) {
    const t = rand() * 2 - 1, a = rand();
    const width = 1.9 * (0.55 + 0.45 * a);
    const x = t * width, y = -1.45 - a * 0.75 + 0.18 * (1 - Math.abs(t)) ** 2;
    const z = 0.32 * Math.cos(t * 1.4) * (1 - a * 0.3) - 0.1;
    push(x, y, z, 0, Math.abs(t) > 0.92 || a < 0.04 ? 0.8 : 0.18);
  }
  return { positions, jaw, seed, edge, count: n };
}

/** Topographic contour wireframe (horizontal slices + facial meridians) as line-segment pairs. */
export function buildAvatarWire(slices = 30, segments = 120): { positions: Float32Array; jaw: Float32Array; count: number } {
  const pos: number[] = []; const jaw: number[] = [];
  const point = (theta: number, v: number) => {
    // theta around Y (0 = facing viewer), v in [-0.97, 0.98] is the unit-sphere height
    const s = Math.sqrt(Math.max(0, 1 - v * v)); const x = s * Math.sin(theta), y = v, z = s * Math.cos(theta);
    const r = headRadius(x, y, z);
    const j = smooth(-0.45, -0.62, y) * smooth(0.1, 0.55, z) * (1 - smooth(0.45, 0.75, Math.abs(x)));
    return [x * r, y * r * 1.08 + 0.15, z * r, j];
  };
  const seg = (a: number[], b: number[]) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2]); jaw.push(a[3], b[3]); };
  for (let i = 0; i < slices; i++) {
    const v = -0.95 + (i / (slices - 1)) * 1.92;
    for (let k = 0; k < segments; k++) seg(point((k / segments) * Math.PI * 2, v), point(((k + 1) / segments) * Math.PI * 2, v));
  }
  // meridians concentrated on the face so the profile (brow, nose, lips, chin) reads in 3/4 view
  for (const theta of [-1.2, -0.85, -0.55, -0.3, -0.12, 0, 0.12, 0.3, 0.55, 0.85, 1.2, Math.PI]) {
    for (let k = 0; k < 64; k++) seg(point(theta, -0.95 + (k / 64) * 1.92), point(theta, -0.95 + ((k + 1) / 64) * 1.92));
  }
  return { positions: new Float32Array(pos), jaw: new Float32Array(jaw), count: pos.length / 3 };
}
