/**
 * Maps the *actual* runtime state of ABUD to visual targets for the 3D Core.
 * No state here is invented: the renderer only animates what the app reports
 * (assistant state, real task-step events, real microphone/TTS amplitude).
 */
export type AppState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'executing' | 'error';
export type Activity = 'none' | 'research' | 'tool' | 'success' | 'error';
export type VisualMode = 'core' | 'avatar';

export interface VisualTargets {
  /** overall energy 0..1 (emissive strength, displacement) */
  energy: number;
  /** angular speed multiplier */
  spin: number;
  /** particle flow speed */
  flow: number;
  /** particles pulled toward the core (listening attention) */
  attract: number;
  /** particles/nodes pushed outward (research) */
  expand: number;
  /** how much live audio drives the visuals */
  audioGain: number;
  /** 0 = crimson, 1 = warm white highlight (thinking pathways), -1 = desaturated (error) */
  tint: number;
  /** pathway pulse rate (information flow) */
  pathways: number;
  /** target frames per second */
  fps: number;
  label: string;
}

const BASE: Record<AppState, VisualTargets> = {
  idle:         { energy: 0.22, spin: 0.25, flow: 0.15, attract: 0,   expand: 0,   audioGain: 0,   tint: 0,    pathways: 0.15, fps: 30, label: 'Siaga' },
  listening:    { energy: 0.45, spin: 0.35, flow: 0.3,  attract: 0.6, expand: 0,   audioGain: 1,   tint: 0,    pathways: 0.2,  fps: 60, label: 'Mendengarkan' },
  transcribing: { energy: 0.5,  spin: 0.5,  flow: 0.45, attract: 0.3, expand: 0,   audioGain: 0.2, tint: 0.2,  pathways: 0.5,  fps: 60, label: 'Memahami' },
  thinking:     { energy: 0.62, spin: 0.85, flow: 0.8,  attract: 0.1, expand: 0.1, audioGain: 0,   tint: 0.35, pathways: 1,    fps: 60, label: 'Berpikir' },
  speaking:     { energy: 0.55, spin: 0.4,  flow: 0.35, attract: 0,   expand: 0.15,audioGain: 1,   tint: 0.1,  pathways: 0.3,  fps: 60, label: 'Berbicara' },
  executing:    { energy: 0.7,  spin: 0.6,  flow: 0.6,  attract: 0,   expand: 0.2, audioGain: 0,   tint: 0.25, pathways: 0.8,  fps: 60, label: 'Menjalankan' },
  error:        { energy: 0.3,  spin: 0.12, flow: 0.1,  attract: 0,   expand: 0,   audioGain: 0,   tint: -1,   pathways: 0,    fps: 30, label: 'Perlu perhatian' },
};

/**
 * Real owner-facing conditions that outrank the task step (roadmap P4 avatar refinement):
 * `approval` is a Guardian request waiting for the owner (critical = level 4: send/delete/pay),
 * `locked` is Emergency Stop. Both come from the app's own events, never guessed.
 */
export interface Signals { approval?: 'none' | 'waiting' | 'critical'; locked?: boolean }

export function visualTargets(state: AppState, activity: Activity = 'none', sleeping = false, signals: Signals = {}): VisualTargets {
  if (signals.locked) return { energy: 0.08, spin: 0, flow: 0, attract: 0, expand: 0, audioGain: 0, tint: -1, pathways: 0, fps: 10, label: 'Terkunci · Emergency Stop' };
  if (signals.approval === 'critical') return { energy: 0.78, spin: 0.1, flow: 0.25, attract: 0.9, expand: 0, audioGain: 0, tint: 0.9, pathways: 0.15, fps: 60, label: 'Menunggu izinmu · level 4' };
  if (signals.approval === 'waiting') return { energy: 0.52, spin: 0.15, flow: 0.2, attract: 0.75, expand: 0, audioGain: 0, tint: 0.6, pathways: 0.15, fps: 60, label: 'Menunggu izinmu' };
  const t = { ...BASE[state] ?? BASE.idle };
  if (activity === 'research' && (state === 'executing' || state === 'thinking' || state === 'idle')) {
    t.expand = 0.85; t.pathways = 1; t.flow = Math.max(t.flow, 0.6); t.label = 'Meriset'; t.fps = 60;
  } else if (activity === 'tool' && state !== 'error') {
    t.energy = Math.max(t.energy, 0.65); t.spin = Math.max(t.spin, 0.55); t.pathways = Math.max(t.pathways, 0.8); t.label = 'Menjalankan tool'; t.fps = 60;
  } else if (activity === 'success' && state === 'idle') {
    t.energy = 0.6; t.tint = 0.5; t.label = 'Selesai';
  } else if (activity === 'error') {
    t.tint = -1; t.energy = Math.min(t.energy, 0.35); t.label = 'Gagal';
  }
  if (sleeping && state === 'idle' && activity === 'none') {
    t.energy = 0.1; t.spin = 0.08; t.flow = 0.05; t.pathways = 0; t.fps = 10; t.label = 'Tidur';
  }
  return t;
}

/** Derive activity from a real task-step event label/status. */
export function activityFromStep(step: { label: string; status: string } | null | undefined): Activity {
  if (!step) return 'none';
  if (step.status === 'failed') return 'error';
  if (step.status === 'done' || step.status === 'success') return 'success';
  return /riset|sumber|artikel|research|internet|web/i.test(step.label) ? 'research' : 'tool';
}

/** Root-mean amplitude from analyser bins (0..1). Returns 0 for missing audio. */
export function amplitude(bins: readonly number[] | undefined): { level: number; low: number; high: number } {
  if (!bins || !bins.length) return { level: 0, low: 0, high: 0 };
  let sum = 0, low = 0, high = 0; const half = Math.floor(bins.length / 2);
  for (let i = 0; i < bins.length; i++) { const v = Number.isFinite(bins[i]) ? Math.min(1, Math.max(0, bins[i])) : 0; sum += v * v; if (i < half) low += v; else high += v; }
  return { level: Math.min(1, Math.sqrt(sum / bins.length) * 1.6), low: low / Math.max(1, half), high: high / Math.max(1, bins.length - half) };
}

/** Frame-rate independent exponential smoothing. */
export const approach = (current: number, target: number, dt: number, rate = 4) => current + (target - current) * (1 - Math.exp(-rate * dt));
