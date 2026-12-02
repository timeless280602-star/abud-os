/**
 * Voice session model for hands-free conversation with barge-in.
 *
 * Pure, side-effect-free pieces so they can be unit tested without audio hardware:
 *  - an explicit state machine (states the UI can show, legal transitions, event log)
 *  - interruption intent ("stop", "lanjut", "ulang", "batal", or a new instruction)
 *  - an echo-aware speech gate used while ABUD's own voice is playing
 *  - a speech plan that makes the first spoken chunk short so audio starts sooner
 *  - latency bookkeeping for barge-in (speech onset → playback stopped)
 */

export type VoiceState =
  | 'idle' | 'listening' | 'detecting' | 'processing' | 'thinking'
  | 'speaking' | 'interrupted' | 'executing' | 'waiting-auth' | 'recovering';

const ALLOWED: Record<VoiceState, VoiceState[]> = {
  idle: ['listening', 'processing', 'thinking', 'executing', 'speaking', 'recovering'],
  listening: ['detecting', 'processing', 'thinking', 'executing', 'speaking', 'idle', 'recovering'],
  detecting: ['processing', 'listening', 'idle', 'recovering'],
  processing: ['thinking', 'executing', 'listening', 'speaking', 'idle', 'recovering'],
  thinking: ['speaking', 'executing', 'waiting-auth', 'listening', 'idle', 'interrupted', 'recovering'],
  executing: ['speaking', 'thinking', 'waiting-auth', 'listening', 'idle', 'interrupted', 'recovering'],
  'waiting-auth': ['executing', 'thinking', 'speaking', 'idle', 'listening', 'recovering'],
  speaking: ['interrupted', 'listening', 'idle', 'thinking', 'speaking', 'recovering'],
  interrupted: ['detecting', 'processing', 'listening', 'speaking', 'idle', 'recovering'],
  recovering: ['idle', 'listening'],
};

/** Indonesian labels for the UI. */
export const VOICE_STATE_LABEL: Record<VoiceState, string> = {
  idle: 'Siaga', listening: 'Mendengarkan', detecting: 'Mendeteksi ucapan', processing: 'Memproses ucapan',
  thinking: 'Berpikir', speaking: 'Berbicara', interrupted: 'Dipotong', executing: 'Menjalankan tugas',
  'waiting-auth': 'Menunggu izin', recovering: 'Memulihkan',
};

/** Maps the app's coarse runtime state onto the voice state machine. */
export function voiceStateFor(app: string): VoiceState {
  switch (app) {
    case 'listening': return 'listening';
    case 'transcribing': return 'processing';
    case 'thinking': return 'thinking';
    case 'speaking': return 'speaking';
    case 'executing': return 'executing';
    case 'error': return 'recovering';
    default: return 'idle';
  }
}

export interface VoiceEvent { at: number; from: VoiceState; to: VoiceState; reason: string }

export class VoiceSession {
  private current: VoiceState = 'idle';
  private log: VoiceEvent[] = [];
  private onsetAt = -Infinity;
  private latencies: number[] = [];
  constructor(private now: () => number = () => performance.now(), private onChange?: (s: VoiceState) => void) {}
  get state() { return this.current; }
  get events(): readonly VoiceEvent[] { return this.log; }
  /** Returns false (and keeps the state) for an illegal transition, so callers cannot desync the UI silently. */
  to(next: VoiceState, reason = ''): boolean {
    if (next === this.current) return true;
    // Every state may fall back to idle (stop / emergency) or into recovery.
    if (!ALLOWED[this.current].includes(next) && next !== 'idle' && next !== 'recovering') return false;
    this.log.push({ at: this.now(), from: this.current, to: next, reason });
    if (this.log.length > 200) this.log.shift();
    this.current = next;
    this.onChange?.(next);
    return true;
  }
  /** Speech detected while ABUD was talking. */
  speechOnset(at = this.now()) { this.onsetAt = at; }
  /** Playback actually stopped; records onset → stop latency. */
  playbackStopped(at = this.now()): number | undefined {
    if (!Number.isFinite(this.onsetAt)) return;
    const ms = Math.max(0, at - this.onsetAt);
    this.onsetAt = -Infinity;
    this.latencies.push(ms);
    if (this.latencies.length > 50) this.latencies.shift();
    return ms;
  }
  latencyStats() {
    const v = [...this.latencies].sort((a, b) => a - b);
    if (!v.length) return { count: 0 };
    const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
    return { count: v.length, p50: Math.round(q(0.5)), p95: Math.round(q(0.95)), max: Math.round(v[v.length - 1]) };
  }
}

export type InterruptionIntent = 'stop' | 'pause' | 'resume' | 'repeat' | 'cancel-task' | 'new';

/** What did the user mean when they talked over ABUD? Only short, unambiguous phrases are control words. */
export function classifyInterruption(raw: string): InterruptionIntent {
  const t = raw.toLowerCase().normalize('NFKC').replace(/^(?:\s*(?:eh|oke|ok|udah|sudah|ya|hmm|bud|abud)[,\s]+)+/g, '').replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = t ? t.split(' ') : [];
  if (!words.length) return 'new';
  if (/\b(?:batal(?:in|kan)?|cancel|hentikan (?:tugas|proses|kerjaan)(?:nya)?|stop (?:tugas|proses|kerjaan)(?:nya)?|nggak jadi|gak jadi|ga jadi|enggak jadi)\b/.test(t) && words.length <= 6) return 'cancel-task';
  if (/^(?:ulang(?:i|in)?|repeat)\b|\b(?:ulang(?:i|in)? (?:bagian |yang )?(?:terakhir|tadi)|say that again|bisa diulang)\b/.test(t) && words.length <= 6) return 'repeat';
  if (/^(?:lanjut(?:in|kan)?|terus(?:in|kan)?|continue|go on|keep going)(?: (?:aja|lagi|dong|ngomongnya|penjelasannya|bacanya))*$/.test(t)) return 'resume';
  if (/^(?:bentar|tunggu|sebentar|pause|jeda|wait)(?: (?:dulu|ya|dong|bentar))*$/.test(t)) return 'pause';
  if (/^(?:stop|diam|diem|cukup|udah|sudah|shut up|enough|berhenti|hush)(?: (?:dulu|aja|ngomong|bicara|ya|dong|gw mau ngomong|gue mau ngomong|aku mau ngomong|saya mau bicara))*$/.test(t)) return 'stop';
  if (/^(?:stop|diam|diem|bentar|tunggu)\b.{0,30}\b(?:mau ngomong|mau nanya|mau bicara)\b/.test(t)) return 'stop';
  return 'new';
}

/**
 * Echo-aware onset gate. While ABUD speaks, residual echo that survives AEC scales with the
 * playback level, so the mic must exceed both an absolute floor and a fraction of the output.
 * `ratio` is the interruption sensitivity knob (lower = easier to interrupt).
 */
export function bargeInThreshold(base: number, outputRms: number, ratio = 0.6): number {
  const out = Number.isFinite(outputRms) ? Math.max(0, outputRms) : 0;
  return Math.max(base, out * ratio);
}

/** Split text for TTS: a short first chunk so speech starts quickly, then larger chunks. */
export function speechPlan(chunks: string[], firstMax = 180, restMax = 600): string[] {
  const sentences = chunks.flatMap((c) => c.match(/[^.!?\n]+[.!?\n]*/g) ?? [c]).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const s of sentences) {
    const limit = out.length === 0 ? firstMax : restMax;
    if (cur && (cur + ' ' + s).length > limit) { out.push(cur); cur = s; }
    else cur = cur ? cur + ' ' + s : s;
    while (cur.length > (out.length === 0 ? firstMax : restMax) * 1.5) {
      const lim = out.length === 0 ? firstMax : restMax;
      let cut = cur.lastIndexOf(' ', lim); if (cut < 1) cut = lim;
      out.push(cur.slice(0, cut).trim()); cur = cur.slice(cut).trim();
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Remembers what was left unsaid after an interruption so "lanjut" / "ulang" can work. */
export class SpeechMemory {
  private remaining: string[] = [];
  private last = '';
  private privateLocal = false;
  set(remaining: string[], last: string, privateLocal: boolean) { this.remaining = remaining; this.last = last; this.privateLocal = privateLocal; }
  clear() { this.remaining = []; this.last = ''; }
  resume(): { chunks: string[]; privateLocal: boolean } | undefined { if (!this.remaining.length) return; const r = { chunks: this.remaining, privateLocal: this.privateLocal }; this.remaining = []; return r; }
  repeat(): { chunks: string[]; privateLocal: boolean } | undefined { return this.last ? { chunks: [this.last], privateLocal: this.privateLocal } : undefined; }
  get hasRemaining() { return this.remaining.length > 0; }
}

/** Index in `text` right after `prefix`, ignoring differences in whitespace; -1 when `text` does not start with it. */
export function alignPrefix(text: string, prefix: string): number {
  let i = 0, j = 0;
  while (j < prefix.length) {
    if (/\s/.test(prefix[j])) { j++; continue; }
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length || text[i] !== prefix[j]) return -1;
    i++; j++;
  }
  return i;
}

/**
 * RC25 streaming speech: turns the answer's text deltas into sentences that can be spoken while the rest is
 * still being written. The first sentence goes out as soon as it ends; later ones once about 40+ chars of whole sentences are ready.
 * Anything that looks like markup (<tag>, code fences) freezes it: the rest waits for the final answer.
 * finish() compares the final answer with what was already spoken and returns only the unspoken remainder;
 * if the final text no longer starts with what was spoken (the answer was rewritten), it returns nothing.
 */
export class SpeechStream {
  private raw = '';
  private used = 0;
  private frozen = false;
  private sent = 0;
  constructor(private clean: (s: string) => string[], private firstMin = 12, private restMin = 40) {}
  get started() { return this.sent > 0; }
  private inThink = false;
  push(delta: string): string[] {
    if (this.frozen || typeof delta !== 'string' || !delta) return [];
    // Reasoning models (qwen3) write <think>…</think> first: it is never spoken.
    let d = delta;
    while (d) {
      if (this.inThink) { const k = d.indexOf('</think>'); if (k < 0) return []; d = d.slice(k + 8); this.inThink = false; continue; }
      const k = d.indexOf('<think'); if (k < 0) { this.raw += d; break; }
      this.raw += d.slice(0, k); const e = d.indexOf('>', k); this.inThink = true; d = e < 0 ? '' : d.slice(e + 1);
    }
    let rest = this.raw.slice(this.used);
    // Markup (<tag>, code fence, link): speak whole sentences before it, then wait for the final answer.
    const mark = rest.search(/<|```|\[[^\]]*\]\(/);
    if (mark >= 0) { this.frozen = true; rest = rest.slice(0, mark); }
    const min = this.sent ? this.restMin : this.firstMin;
    // First chunk: the shortest run of whole sentences that reaches firstMin, so audio starts as early as possible.
    // Later chunks: every whole sentence available, once there is at least restMin of it.
    let cut = -1;
    for (const m of rest.matchAll(/[.!?…](?=\s)|\n/g)) {
      const end = m.index! + m[0].length;
      if (rest.slice(0, end).trim().length < min) continue;
      cut = end;
      if (!this.sent && !this.frozen) break;
    }
    if (cut < 0) return [];
    const take = rest.slice(0, cut);
    this.used += cut;
    const out = this.clean(take).filter((s) => s.trim());
    if (out.length) this.sent += out.length;
    return out;
  }
  /** What is still unsaid of the final answer, or undefined when nothing was streamed (use the normal path). */
  finish(final: string): string[] | undefined {
    if (!this.started) return undefined;
    const text = String(final ?? '').replace(/<think\b[^>]*>[\s\S]*?(?:<\/think\s*>|$)/gi, ' ').trimStart();
    const spoken = this.raw.slice(0, this.used);
    let at = alignPrefix(text, spoken);
    if (at < 0) {
      // The final answer was edited (for example a correction note in front): continue after the last spoken words if they are still there.
      const tail = spoken.trim().slice(-40);
      const k = tail.length >= 12 ? text.lastIndexOf(tail) : -1;
      if (k < 0) return [];
      at = k + tail.length;
    }
    const rest = text.slice(at);
    return rest.trim() ? this.clean(rest).filter((s) => s.trim()) : [];
  }
}
