/* Portions adapted from OpenJarvis desktop-v1.0.5 `learning/routing/complexity.py`,
 * `learning/routing/router.py` (HeuristicRouter) and `intelligence/model_catalog.py`.
 * Copyright 2025 The OpenJarvis Authors, Apache-2.0. Modified for ABUD: TypeScript port,
 * Indonesian signals, hardware/privacy/tool-calling constraints, Groq free-tier policy.
 * See third-party/openjarvis/NOTICE.md.
 */

export type Tier = 'trivial' | 'simple' | 'moderate' | 'complex' | 'very_complex';
export interface Complexity { score: number; tier: Tier; maxTokens: number; signals: Record<string, number | boolean> }

const CODE = /```|`[^`]+`|\bdef\s|\bclass\s|\bimport\s|\bfunction\s|\bconst\s|\blet\s|\bif\s*\(|=>|#include|\bscript\b|\bkode\b|\bcoding\b|\bbug\b|\berror\b.*\bline\b/i;
const MATH = /\bsolve\b|\bintegral\b|\bequation\b|\bproof\b|\bderivative\b|\bmatrix\b|\btheorem\b|\bcalculate\b|\bcompute\b|\bprobability\b|\bhitung(?:kan)?\b|\bpersamaan\b|\bturunan\b|\bpeluang\b|\bstatistik\b/i;
const REASON = /\bexplain\b|\banalyze\b|\bcompare\b|\bwhy\b|\bstep[- ]by[- ]step\b|\breason\b|\bpros\s+and\s+cons\b|\btrade-?\s*offs?\b|\bevaluate\b|\bjelaskan\b|\banalisis\b|\bbandingkan\b|\bkenapa\b|\bmengapa\b|\blangkah demi langkah\b|\bkelebihan dan kekurangan\b|\bevaluasi\b|\bstrategi\b/i;
const MULTI = /\bstep\s*\d|\b(?:and\s+also|additionally|furthermore|lalu|kemudian|setelah itu|selanjutnya)\b|\b\d+\.\s/i;
const CREATIVE = /\bcreate\b|\bdesign\b|\bdraft\b|\bcompose\b|\bwrite\b|\bbuat(?:kan)?\b|\brancang\b|\btulis(?:kan)?\b|\bsusun\b/i;
const TOKENS: Record<Tier, number> = { trivial: 512, simple: 1024, moderate: 2048, complex: 4096, very_complex: 8192 };
const THINKING = /qwen3|qwq|deepseek-r1|gpt-oss|o1-|o3-|o4-|thinking/i;

export function scoreComplexity(query: string): Complexity {
  const q = String(query ?? '');
  const len = q.length;
  const length = len < 20 ? 0 : len < 100 ? 0.3 : len < 300 ? 0.6 : len < 800 ? 0.8 : 1;
  const hasCode = CODE.test(q), hasMath = MATH.test(q);
  const domain = hasCode && hasMath ? 1 : hasMath ? 0.8 : hasCode ? 0.7 : 0;
  const hasReason = REASON.test(q), hasMulti = MULTI.test(q);
  const reasoning = hasReason && hasMulti ? 1 : hasMulti ? 0.8 : hasReason ? 0.6 : 0;
  const parts = (q.match(/\?/g) ?? []).length + (q.match(/^\s*(?:\d+[.)]|[-*])\s/gm) ?? []).length;
  const multi = parts <= 1 ? 0 : parts <= 3 ? 0.5 : 1;
  const creative = CREATIVE.test(q) ? 0.7 : 0;
  const score = Math.max(0, Math.min(1, 0.2 * length + 0.25 * domain + 0.25 * reasoning + 0.15 * multi + 0.15 * creative));
  const tier: Tier = score < 0.15 ? 'trivial' : score < 0.3 ? 'simple' : score < 0.55 ? 'moderate' : score < 0.8 ? 'complex' : 'very_complex';
  return { score: Math.round(score * 1000) / 1000, tier, maxTokens: TOKENS[tier], signals: { length, domain, reasoning, multi, creative, hasCode, hasMath, hasReason, hasMulti } };
}

export interface ModelCandidate {
  name: string;
  provider: 'ollama' | 'groq';
  /** billions of parameters, if known */
  params?: number;
  /** on-disk / resident size in bytes */
  sizeBytes?: number;
  context?: number;
  toolCalling: boolean;
  vision: boolean;
  /** recent observed latency ms (moving average) */
  latencyMs?: number;
  available: boolean;
}

export interface Hardware { freeRamBytes: number; totalRamBytes: number; freeVramBytes?: number; onBattery?: boolean }
export interface RouteRequest {
  text: string;
  privacy: 'private' | 'public';
  needsTools?: boolean;
  needsVision?: boolean;
  /** user allows Groq free-tier for public content */
  cloudAllowed: boolean;
  /** explicit configured model, never silently swapped */
  pinned?: string;
  urgency?: number; // 0..1, voice is urgent
}
export interface RouteDecision { model?: ModelCandidate; reason: string; complexity: Complexity; maxTokens: number; rejected: { name: string; why: string }[] }

const G = 1024 ** 3;
// Known tool-calling families on Ollama (model cards list "tools").
const TOOL_FAMILIES = /^(?:qwen2\.5|qwen3|qwen3\.5|llama3\.1|llama3\.2|llama3\.3|llama4|mistral(?:-nemo|-small)?|mixtral|command-r|granite3|granite4|hermes3|firefunction|nemotron|gpt-oss|smollm2|phi4-mini|cogito|devstral|magistral)/i;
const VISION_FAMILIES = /(?:llava|vision|qwen2\.5vl|qwen2-vl|gemma3|llama3\.2-vision|minicpm-v|moondream)/i;

export function inferCapabilities(name: string): { toolCalling: boolean; vision: boolean; params?: number } {
  const base = name.toLowerCase().split('/').pop() ?? name.toLowerCase();
  const m = /:(\d+(?:\.\d+)?)b\b/.exec(base) ?? /[-_](\d+(?:\.\d+)?)b\b/.exec(base);
  return { toolCalling: TOOL_FAMILIES.test(base), vision: VISION_FAMILIES.test(base), params: m ? Number(m[1]) : undefined };
}

/** Estimated resident memory for a model (bytes), conservative. */
export function residentEstimate(c: ModelCandidate): number {
  if (c.sizeBytes) return c.sizeBytes * 1.25 + 0.5 * G;
  if (c.params) return c.params * 0.65 * G + 0.75 * G; // ~Q4 quantisation
  return 6 * G;
}

/**
 * Pick a model. Privacy is a hard constraint: private context is never routed to
 * a cloud provider, regardless of availability. Paid providers are not modelled at all.
 */
export function routeModel(req: RouteRequest, candidates: ModelCandidate[], hw: Hardware): RouteDecision {
  const complexity = scoreComplexity(req.text);
  const rejected: { name: string; why: string }[] = [];
  const budget = Math.max(0, (hw.freeVramBytes && hw.freeVramBytes > 2 * G ? Math.max(hw.freeVramBytes, hw.freeRamBytes) : hw.freeRamBytes) - 1.5 * G);
  const eligible = candidates.filter((c) => {
    if (!c.available) { rejected.push({ name: c.name, why: 'tidak tersedia' }); return false; }
    if (c.provider === 'groq' && (req.privacy === 'private' || !req.cloudAllowed)) { rejected.push({ name: c.name, why: req.privacy === 'private' ? 'konteks privat hanya lokal' : 'cloud tidak diizinkan' }); return false; }
    if (req.needsTools && !c.toolCalling) { rejected.push({ name: c.name, why: 'tidak mendukung tool calling' }); return false; }
    if (req.needsVision && !c.vision) { rejected.push({ name: c.name, why: 'tidak mendukung vision' }); return false; }
    if (c.provider === 'ollama' && residentEstimate(c) > budget) { rejected.push({ name: c.name, why: 'RAM/VRAM tidak cukup' }); return false; }
    if (/(?:embed|rerank|whisper|tts|nomic|bge-)/i.test(c.name)) { rejected.push({ name: c.name, why: 'bukan model chat' }); return false; }
    return true;
  });
  const maxTokensFor = (m?: ModelCandidate) => (m && THINKING.test(m.name) ? complexity.maxTokens * 2 : complexity.maxTokens);
  if (req.pinned) {
    const pinned = eligible.find((c) => sameModel(c.name, req.pinned!));
    if (pinned) return { model: pinned, reason: 'model dipilih pengguna', complexity, maxTokens: maxTokensFor(pinned), rejected };
    return { reason: 'model pilihan pengguna tidak memenuhi syarat: ' + (rejected.find((r) => sameModel(r.name, req.pinned!))?.why ?? 'tidak terpasang'), complexity, maxTokens: complexity.maxTokens, rejected };
  }
  if (!eligible.length) return { reason: 'tidak ada model yang memenuhi syarat', complexity, maxTokens: complexity.maxTokens, rejected };
  const size = (c: ModelCandidate) => c.params ?? (c.sizeBytes ? c.sizeBytes / (0.65 * G) : 7);
  const local = eligible.filter((c) => c.provider === 'ollama');
  const pool = local.length && (req.privacy === 'private' || complexity.tier === 'trivial' || complexity.tier === 'simple') ? local : eligible;
  const smallest = [...pool].sort((a, b) => size(a) - size(b))[0];
  const largest = [...pool].sort((a, b) => rank(b) - rank(a))[0];
  let model: ModelCandidate; let reason: string;
  if ((req.urgency ?? 0) > 0.8) { model = fastest(pool) ?? smallest; reason = 'percakapan suara: prioritas latensi'; }
  else if (complexity.signals.hasCode) { model = pool.find((c) => /code|coder|devstral/i.test(c.name)) ?? largest; reason = 'tugas kode'; }
  else if (complexity.score <= 0.2) { model = smallest; reason = 'tugas ringan: model kecil'; }
  else if (complexity.signals.hasMath || complexity.score >= 0.55 || complexity.signals.hasReason) { model = largest; reason = 'tugas kompleks: model paling mampu'; }
  else { model = pool.find((c) => c.provider === 'ollama' && size(c) <= 9) ?? smallest; reason = 'default seimbang'; }
  if (hw.onBattery && model.provider === 'ollama' && size(model) > 9 && complexity.tier !== 'very_complex') { model = smallest; reason += '; mode baterai'; }
  return { model, reason, complexity, maxTokens: maxTokensFor(model), rejected };
  function rank(c: ModelCandidate) { return c.provider === 'groq' ? 70 : size(c); }
  function fastest(list: ModelCandidate[]) { return [...list].filter((c) => c.latencyMs !== undefined).sort((a, b) => a.latencyMs! - b.latencyMs!)[0]; }
}

export function sameModel(a: string, b: string) {
  const n = (s: string) => { const t = s.trim().toLowerCase(); return t.includes(':') ? t : t + ':latest'; };
  return n(a) === n(b);
}
