/** Device capability detection and adaptive quality profiles for the 3D Core. */
export type QualityPref = 'auto' | 'high' | 'balanced' | 'low' | 'static';
export type Tier = 'high' | 'balanced' | 'low' | 'static';

export interface Capability { webgl: boolean; webgl2: boolean; renderer: string; software: boolean; cores: number; memoryGb: number }
export interface QualityProfile { tier: Tier; particles: number; avatarPoints: number; dprMax: number; fpsCap: number; detail: number; bloom: boolean; pathways: number }

export const PROFILES: Record<Tier, QualityProfile> = {
  high:     { tier: 'high',     particles: 5200, avatarPoints: 14000, dprMax: 2,    fpsCap: 60, detail: 5, bloom: true,  pathways: 14 },
  balanced: { tier: 'balanced', particles: 2600, avatarPoints: 8000,  dprMax: 1.5,  fpsCap: 60, detail: 4, bloom: true,  pathways: 9 },
  low:      { tier: 'low',      particles: 900,  avatarPoints: 7000,  dprMax: 1,    fpsCap: 30, detail: 3, bloom: false, pathways: 5 },
  static:   { tier: 'static',   particles: 0,    avatarPoints: 0,     dprMax: 1,    fpsCap: 0,  detail: 0, bloom: false, pathways: 0 },
};

export function detectCapability(doc: Document = document, nav: Navigator = navigator): Capability {
  let webgl = false, webgl2 = false, renderer = '';
  try {
    const c = doc.createElement('canvas');
    const gl2 = c.getContext('webgl2') as WebGL2RenderingContext | null;
    const gl = gl2 ?? (c.getContext('webgl') as WebGLRenderingContext | null);
    webgl = !!gl; webgl2 = !!gl2;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) ?? '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { /* no WebGL */ }
  const software = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(renderer);
  return { webgl, webgl2, renderer, software, cores: nav.hardwareConcurrency || 4, memoryGb: (nav as Navigator & { deviceMemory?: number }).deviceMemory ?? 8 };
}

export function pickQuality(pref: QualityPref, cap: Capability, reducedMotion: boolean): QualityProfile {
  if (!cap.webgl || pref === 'static') return PROFILES.static;
  if (pref !== 'auto') return reducedMotion && pref === 'high' ? PROFILES.balanced : PROFILES[pref];
  if (cap.software || cap.cores <= 2 || cap.memoryGb <= 2) return PROFILES.low;
  // RC35 mode hemat: 2013–2016 Intel iGPUs (MacBook Air 2015: Intel HD Graphics 6000) on a 2-core/4-thread CPU.
  if (oldIntelGpu(cap.renderer) && cap.cores <= 4) return PROFILES.low;
  if (reducedMotion) return PROFILES.low;
  if (!cap.webgl2 || cap.cores <= 4 || cap.memoryGb <= 4 || /intel\(r\) (?:hd|uhd) graphics [2-6]\d{2}\b/i.test(cap.renderer)) return PROFILES.balanced;
  return PROFILES.high;
}

/** Intel HD 4000/5000/6000 and Iris 5100/6100 class graphics (Ivy Bridge to Broadwell). */
export function oldIntelGpu(renderer: string): boolean {
  return /intel(?:\(r\))?\s+(?:hd graphics\s+(?:[4-6]\d{3}|[2-5]\d{2})\b|iris(?:\(tm\))?\s+(?:graphics\s+)?(?:5100|6100|5200|6200)\b)/i.test(renderer);
}

/** Step down when frames are consistently slower than the budget. */
export function adaptTier(current: Tier, avgFrameMs: number, fpsCap: number): Tier {
  const budget = 1000 / Math.max(1, fpsCap);
  if (avgFrameMs <= budget * 1.5) return current;
  return current === 'high' ? 'balanced' : current === 'balanced' ? 'low' : current;
}
