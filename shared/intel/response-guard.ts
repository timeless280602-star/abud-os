/**
 * Response guard: small pure helpers that keep every ABUD reply path (chat, voice, phone, tool loop,
 * 9Router/Groq/local providers) from ending in an empty, truncated, leaked or wrong-language answer.
 * Nothing here grants permissions or runs tools; it only shapes text the user already gets.
 */
import { replyLanguage, type ReplyLanguage } from './language';

/** Tool arguments as models really send them: "", "null", fenced JSON, or a JSON string of JSON. */
export function parseToolArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  let text = typeof raw === 'string' ? raw.trim() : raw === undefined || raw === null ? '' : String(raw);
  if (!text || text === 'null' || text === '{}') return {};
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  if (fenced) text = fenced[1].trim();
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw Error('Parameter tool bukan JSON yang valid. Kirim ulang dengan objek JSON.'); }
  // Some models double-encode: "{\"query\":\"x\"}".
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { /* reported below */ } }
  if (value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw Error('Parameter tool harus berupa objek JSON.');
  return value as Record<string, unknown>;
}

/**
 * Removes <think>…</think> (and <thinking>, <reasoning>) blocks that reasoning models behind 9Router or
 * Ollama put into the visible answer. Works on a stream: feed chunks, get only the visible part back.
 */
const OPEN = /<(think|thinking|reasoning)>/i;
export class ThinkFilter {
  private buffer = '';
  private inside: string | undefined;
  push(chunk: string): string {
    this.buffer += chunk;
    let out = '';
    for (;;) {
      if (this.inside) {
        const close = this.buffer.toLowerCase().indexOf(`</${this.inside}>`);
        if (close < 0) { this.buffer = this.buffer.slice(-(this.inside.length + 3)); return out; }
        this.buffer = this.buffer.slice(close + this.inside.length + 3);
        this.inside = undefined;
        continue;
      }
      const m = OPEN.exec(this.buffer);
      if (m) { out += this.buffer.slice(0, m.index); this.buffer = this.buffer.slice(m.index + m[0].length); this.inside = m[1].toLowerCase(); continue; }
      // Keep a possible partial "<thin" at the end for the next chunk.
      const lt = this.buffer.lastIndexOf('<');
      if (lt >= 0 && this.buffer.length - lt < 12 && /^<\/?[a-z]*$/i.test(this.buffer.slice(lt))) { out += this.buffer.slice(0, lt); this.buffer = this.buffer.slice(lt); return out; }
      out += this.buffer; this.buffer = ''; return out;
    }
  }
  /** Whatever is left when the stream ends. An unclosed think block is dropped, a stray "<" is kept. */
  end(): string { const rest = this.inside ? '' : this.buffer; this.buffer = ''; this.inside = undefined; return rest; }
}
export function stripReasoning(text: string): string {
  const f = new ThinkFilter();
  const visible = f.push(String(text ?? '')) + f.end();
  return visible.replace(/^\s*(?:<\/(?:think|thinking|reasoning)>\s*)+/i, '').trim();
}

/** Text content of an OpenAI-compatible delta/message: a string, or an array of {type:"text",text}. */
export function contentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((p) => (typeof p === 'string' ? p : p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string' ? (p as { text: string }).text : '')).join('');
  return '';
}

/** Cut a truncated answer at the last full sentence (or line) and say how to get the rest. */
export function partialAnswer(text: string, lang: ReplyLanguage | undefined = 'id'): string {
  const t = String(text ?? '').trimEnd();
  if (!t) return '';
  let cut = t.length;
  if (t.length > 200) {
    const window = t.slice(Math.floor(t.length * 0.6));
    const ends = [...window.matchAll(/[.!?。؟](?=\s|$)|\n/g)];
    if (ends.length) { const last = ends[ends.length - 1]; cut = Math.floor(t.length * 0.6) + (last.index ?? 0) + 1; }
  }
  // Never leave an unclosed code block.
  let body = t.slice(0, cut).trimEnd();
  if ((body.match(/```/g) ?? []).length % 2 === 1) body += '\n```';
  return body + '\n\n' + continueHint(lang);
}
export function continueHint(lang: ReplyLanguage | undefined): string {
  if (lang === 'en') return '(The answer was cut short by the length limit. Say "continue" for the rest.)';
  if (lang === 'ar') return '(تم اختصار الإجابة بسبب حد الطول. قل "أكمل" للمتابعة.)';
  return '(Jawaban dipotong karena batas panjang. Bilang "lanjutkan" untuk sisanya.)';
}
/** "lanjutkan", "terusin", "continue", "أكمل": a request to continue the previous answer. */
export function continueRequest(raw: string): boolean {
  return /^\s*(?:(?:oke|ok|ya|yuk|sip)[, ]+)?(?:lanjut(?:kan|in)?|terus(?:kan|in)?|teruskan|sambung(?:in|kan)?|continue|go on|keep going|more|أكمل|تابع|استمر)(?:\s+(?:dong|ya|lagi|aja|please|jawaban(?:nya)?|yang tadi))*\s*[.!?]*\s*$/i.test(raw);
}

/**
 * When a model ran tools but wrote no answer, show what the tools actually returned instead of
 * a dead-end message ("Tidak ada jawaban teks dari model").
 */
export function toolResultSummary(messages: readonly { role: string; content: string | null; tool_calls?: { id: string; function: { name: string } }[]; tool_call_id?: string }[], lang: ReplyLanguage | undefined = 'id'): string {
  const names = new Map<string, string>();
  for (const m of messages) for (const c of m.tool_calls ?? []) names.set(c.id, c.function.name);
  const lines: string[] = [];
  for (const m of messages) {
    if (m.role !== 'tool' || typeof m.content !== 'string') continue;
    let v: { ok?: boolean; outcome?: string; result?: unknown; error?: string } = {};
    try { v = JSON.parse(m.content); } catch { v = { ok: true, result: m.content }; }
    const name = names.get(m.tool_call_id ?? '') ?? 'tool';
    const detail = v.ok === false ? String(v.error ?? 'gagal') : shortValue(v.result);
    const mark = v.ok === false ? '✗' : v.outcome === 'unverified' ? '•' : '✓';
    lines.push(`${mark} ${name}: ${detail}`);
  }
  if (!lines.length) return '';
  const head = lang === 'en' ? 'Here is what the tools returned:' : lang === 'ar' ? 'هذه نتائج الأدوات:' : 'Ini hasil dari tindakan yang dijalankan:';
  return head + '\n' + lines.slice(-6).join('\n');
}
function shortValue(v: unknown): string {
  if (v === undefined || v === null || v === '') return 'selesai';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > 280 ? flat.slice(0, 277) + '…' : flat;
}

/** Envelopes the desktop renderer decodes; a phone or other plain client needs the text only. */
export function plainReply(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  if (value.startsWith('ABUD_LOCAL_RESULT_V1\n')) return value.slice('ABUD_LOCAL_RESULT_V1\n'.length);
  if (value.startsWith('ABUD_CONTEXT_ANSWER_V1\n')) {
    try { const v = JSON.parse(value.slice('ABUD_CONTEXT_ANSWER_V1\n'.length)); if (typeof v?.text === 'string') return v.text; } catch { /* fall through */ }
    return value.slice('ABUD_CONTEXT_ANSWER_V1\n'.length);
  }
  return value;
}

/**
 * The answer tells the user to say or type a command ("ucapkan: buka Chrome") instead of doing it.
 * The caller then routes the original request to the tool path rather than showing the deflection.
 */
export function commandDeflection(answer: string): boolean {
  const t = String(answer ?? '');
  // A quoted command the owner is told to say/type: "buka …", "cari …", "/browser …", "open …".
  const command = String.raw`["“'«]?\s*(?:\/[a-z]|(?:buka(?:in|kan)?|cari(?:in|kan)?|cek|periksa|putar|setel|kirim|ingatkan|jalankan|nyalakan|matikan|tutup|bacakan|riset|open|search|play|check|send|remind|run|launch)\b)`;
  return new RegExp(String.raw`\b(?:ucapkan|katakan|ketik(?:kan)?|bilang|sebut(?:kan)?|perintahkan|say|type)\s*(?:aja|saja|just)?\s*(?:perintah\s*)?[:"“'«]\s*` + command, 'i').test(t)
    || new RegExp(String.raw`\b(?:gunakan|pakai|use)\s+(?:perintah|the command)\s*[:"“']?\s*` + command, 'i').test(t);
}

/** Owner-facing failure line in the owner's language, so an English/Arabic speaker is not answered in Indonesian. */
export function failureLine(raw: string, why: string): string {
  const lang = replyLanguage(raw);
  const reason = why.trim().replace(/[.\s]+$/, '');
  if (lang === 'en') return `I can't answer that right now${reason ? ` (${reason})` : ''}. Nothing was run. Please try again in a moment.`;
  if (lang === 'ar') return `لا أستطيع الرد على ذلك الآن${reason ? ` (${reason})` : ''}. لم يتم تنفيذ أي إجراء. حاول مرة أخرى بعد قليل.`;
  return `Gue belum bisa menanggapi ucapan itu sekarang${reason ? ` (${reason})` : ''}. Tidak ada tindakan yang dijalankan. Coba lagi sebentar lagi.`;
}
