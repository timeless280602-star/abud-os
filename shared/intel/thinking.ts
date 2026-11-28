/**
 * F01 Adaptive Thinking: picks how hard the model should think for this request.
 *
 * Explicit user cues win ("jawab singkat", "pikirkan matang-matang"). Otherwise the existing
 * complexity tier decides; voice input stays at most balanced so spoken replies stay quick.
 * The plan sets the Groq reasoning effort and output budget, scales the local output budget, and
 * uses Qwen3's documented /think and /no_think soft switches for Qwen3 models only.
 */
export type Depth = 'quick' | 'balanced' | 'deep';
export type ComplexityTier = 'trivial' | 'simple' | 'moderate' | 'complex' | 'very_complex';
export interface ThinkingPlan {
  depth: Depth; explicit: boolean; reason: string;
  groqEffort: 'low' | 'medium' | 'high'; cloudTokens: number; localScale: number;
}

const DEEP = /\b(?:pikir(?:kan|in)?\s+(?:matang(?:-matang)?|dalam(?:-dalam)?|baik(?:-baik)?|dengan teliti|lebih dalam)|secara (?:mendalam|teliti|rinci|detail)|analisis (?:mendalam|lengkap)|langkah demi langkah|step[- ]by[- ]step|think (?:hard|carefully|deeply|step by step)|reason carefully|in depth)\b/i;
const QUICK = /\b(?:jawab(?:an)?\s+(?:singkat|cepat|langsung|pendek)|singkat saja|cepat saja|intinya saja|to the point|tl;?dr|ringkas saja|quick answer|briefly|in short|one line|satu kalimat)\b/i;
const LABEL: Record<Depth, string> = { quick: 'cepat', balanced: 'seimbang', deep: 'mendalam' };
export const depthLabel = (d: Depth) => LABEL[d];

export function thinkingPlan(text: string, tier: ComplexityTier, inputMode: 'voice' | 'text' = 'text'): ThinkingPlan {
  const deepCue = DEEP.test(text), quickCue = QUICK.test(text);
  let depth: Depth, explicit = false, reason: string;
  if (deepCue && !quickCue) { depth = 'deep'; explicit = true; reason = 'diminta berpikir mendalam'; }
  else if (quickCue && !deepCue) { depth = 'quick'; explicit = true; reason = 'diminta jawaban singkat'; }
  else {
    depth = tier === 'trivial' || tier === 'simple' ? 'quick' : tier === 'moderate' ? 'balanced' : 'deep';
    reason = 'kompleksitas ' + tier.replace('_', ' ');
    if (inputMode === 'voice' && depth === 'deep') { depth = 'balanced'; reason += ', dibatasi untuk suara'; }
  }
  return {
    depth, explicit, reason,
    groqEffort: depth === 'deep' ? 'medium' : 'low',
    cloudTokens: depth === 'quick' ? 768 : depth === 'balanced' ? 1024 : 2048,
    localScale: depth === 'quick' ? 0.5 : depth === 'balanced' ? 1 : 1.5,
  };
}

/** Qwen3 soft switch appended to the system prompt; other models are left untouched. */
export function thinkingDirective(model: string, plan: ThinkingPlan): string {
  if (!/qwen3/i.test(model)) return '';
  return plan.depth === 'quick' ? ' /no_think' : plan.depth === 'deep' ? ' /think' : '';
}

/** A style hint so the answer length matches the depth, for any model. */
export function depthGuidance(plan: ThinkingPlan): string {
  return plan.depth === 'quick' ? ' Kedalaman: cepat. Jawab langsung dan ringkas.'
    : plan.depth === 'deep' ? ' Kedalaman: mendalam. Periksa asumsi, pertimbangkan alternatif, dan cek ulang hitungan sebelum menjawab; tampilkan hanya kesimpulan dan alasan pentingnya.'
    : '';
}
