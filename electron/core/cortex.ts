/**
 * CORTEX explainer (roadmap P1.1, first step): "kenapa tadi pakai cloud?" answers from the real decision
 * trail ABUD logged during the owner's previous turn in that chat (routing, model, depth, cloud agent,
 * Guardian), not from a model's guess. Read-only; nothing is sent anywhere.
 */
export interface ActivityLike { at: string; label: string; status: string; detail: string }
const ROUTE_LABELS = new Set(['Semantic routing', 'Conversation V3', 'Agen cloud', 'Groq fallback', 'gpu_route', 'Kedalaman berpikir', 'Percakapan', 'Guardian', 'Proyek', 'Kalkulator profesional', 'Agent profil', 'Koreksi diri', 'inference_trace']);

export function explainCommand(raw: string): boolean {
  const t = String(raw ?? '').trim().toLowerCase().replace(/[?.!]+$/, '');
  return /^(?:(?:abud|bud)[,\s]+)?(?:kenapa|mengapa|knp|why)\s+(?:tadi\s+|barusan\s+|did\s+)?(?:kamu\s+|lu\s+|lo\s+|you\s+)?(?:pakai|pake|lewat|memakai|milih|memilih|use|used|chose)\s+(?:model|ai|cloud|groq|9router|ollama|lokal|local|itu|tool|jalur)\b.*$/.test(t)
    || /^(?:(?:abud|bud)[,\s]+)?(?:jejak|alasan)\s+(?:keputusan|routing|model)(?:\s+(?:tadi|terakhir))?$/.test(t)
    || /^(?:jelaskan|jelasin)\s+(?:routing|keputusan model)(?:\s+(?:tadi|terakhir))?$/.test(t);
}

/** Decision trail between two instants (newest last), from the activity log (stored newest first). */
export function decisionTrail(activity: readonly ActivityLike[], from: string, to: string): ActivityLike[] {
  const a = Date.parse(from), b = Date.parse(to);
  return activity.filter(x => { const t = Date.parse(x.at); return t >= a && t <= b && (ROUTE_LABELS.has(x.label) || x.label.startsWith('Agen') || x.label === 'Groq fallback'); }).slice().reverse();
}

export function explainTrail(trail: readonly ActivityLike[]): string {
  if (!trail.length) return 'Gue belum punya jejak keputusan untuk giliran sebelumnya di chat ini (mungkin dijawab langsung oleh perintah lokal tanpa memilih model).';
  const pretty: Record<string, string> = { 'Semantic routing': 'Pahami maksud', 'Conversation V3': 'Jalur percakapan', 'Agen cloud': 'Agen cloud', 'Groq fallback': 'Cadangan cloud', gpu_route: 'Pilih model lokal', 'Kedalaman berpikir': 'Kedalaman berpikir', 'Percakapan': 'Hasil', Guardian: 'Guardian', Proyek: 'Proyek', 'Koreksi diri': 'Koreksi diri' };
  const lines = trail.slice(-12).map(x => `- ${pretty[x.label] ?? x.label}${x.status === 'failed' ? ' (gagal)' : ''}: ${x.detail.replace(/\s+/g, ' ').slice(0, 220)}`);
  return 'Jejak keputusan giliran sebelumnya (dari log ABUD, bukan tebakan):\n' + lines.join('\n');
}
