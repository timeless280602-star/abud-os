/**
 * RC35: Asisten Uji Akhir. Turns DAFTAR_TES_AKHIR_BARA.md into steps the owner
 * can tick inside ABUD (Berhasil / Gagal / Lewati), and builds a "Laporan Masalah"
 * text that never carries API keys, tokens, e-mail addresses or phone numbers.
 */

export type TestPlatform = 'all' | 'mac' | 'windows';
export type TestStep = { id: string; text: string; platform: TestPlatform; group?: string };
export type TestSection = { id: string; title: string; steps: TestStep[] };
export type StepStatus = 'ok' | 'fail' | 'skip';
export type StepResult = { status: StepStatus; note: string; at: string; text: string; section: string };
export type TestResults = Record<string, StepResult>;

/** Stable short id from text, so results survive a re-ordered or extended checklist. */
export function stepId(section: string, text: string): string {
  let h = 0x811c9dc5;
  for (const ch of section + '\u0000' + text.replace(/\s+/g, ' ').trim()) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, '0');
}

const STEP = /^\s*(?:\d+\.|-\s*\[[ xX]?\]|-)\s+(.+)$/;
const MAC = /^(?:Mac\b\s*[:(]|Di Mac\b|Mac \()/i;
const WIN = /^(?:Windows\b\s*:|Di PC Windows\b)/i;

export function platformOf(text: string, group?: string): TestPlatform {
  if (MAC.test(text)) return 'mac';
  if (WIN.test(text)) return 'windows';
  if (group && /^mac$/i.test(group.trim())) return 'mac';
  return 'all';
}

export function parseChecklist(md: string): TestSection[] {
  const out: TestSection[] = [];
  let cur: TestSection | undefined;
  let group: string | undefined;
  let last: TestStep | undefined;
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    const head = /^##\s+(.+)$/.exec(line);
    if (head) { cur = { id: stepId('', head[1]), title: head[1].trim(), steps: [] }; out.push(cur); group = undefined; last = undefined; continue; }
    if (!cur || !line.trim() || /^#\s/.test(line)) { last = undefined; continue; }
    const m = STEP.exec(line);
    if (m) {
      const text = m[1].trim();
      last = { id: stepId(cur.title, text), text, platform: platformOf(text, group), ...(group ? { group } : {}) };
      cur.steps.push(last);
      continue;
    }
    // A short line on its own inside a section is a group caption ("Mac", "Kendali PC").
    if (!last && line.trim().length <= 70 && !/[.:]$/.test(line.trim()) && !line.includes("→") && !/^\s/.test(line)) { group = line.trim(); last = undefined; continue; }
    // Otherwise it is a note: attach it to the previous step, or make the paragraph a step of its own.
    if (last) { last.text += ' ' + line.trim(); last.id = stepId(cur.title, last.text); continue; }
    const text = line.trim();
    last = { id: stepId(cur.title, text), text, platform: platformOf(text, group), ...(group ? { group } : {}) };
    cur.steps.push(last);
  }
  return out.filter((s) => s.steps.length > 0);
}

export function forPlatform(sections: TestSection[], os: string): TestSection[] {
  const mine: TestPlatform = os === 'darwin' ? 'mac' : os === 'win32' ? 'windows' : 'all';
  return sections
    .map((s) => ({ ...s, steps: s.steps.filter((t) => t.platform === 'all' || mine === 'all' || t.platform === mine) }))
    .filter((s) => s.steps.length > 0);
}

export type Progress = { total: number; ok: number; fail: number; skip: number; left: number; percent: number };
export function progress(sections: TestSection[], results: TestResults): Progress {
  let total = 0, ok = 0, fail = 0, skip = 0;
  for (const s of sections) for (const t of s.steps) {
    total++;
    const r = results[t.id]?.status;
    if (r === 'ok') ok++; else if (r === 'fail') fail++; else if (r === 'skip') skip++;
  }
  const done = ok + fail + skip;
  return { total, ok, fail, skip, left: total - done, percent: total ? Math.round((100 * done) / total) : 0 };
}

/** Next unanswered step (first section first), or undefined when everything has an answer. */
export function nextStep(sections: TestSection[], results: TestResults): { section: TestSection; step: TestStep } | undefined {
  for (const section of sections) for (const step of section.steps) if (!results[step.id]) return { section, step };
  return undefined;
}

const SECRET_PATTERNS: [RegExp, string][] = [
  [/\b(gsk|sk|pk|rk|xox[abpr]?|ghp|gho|ghs|github_pat|AIza)[-_][A-Za-z0-9_\-]{12,}/g, '[kunci disamarkan]'],
  [/\bBearer\s+[A-Za-z0-9._\-~+/=]{8,}/gi, 'Bearer [disamarkan]'],
  [/\b\d{6,12}:[A-Za-z0-9_\-]{30,}\b/g, '[token bot disamarkan]'],
  [/((?:api[_-]?key|token|secret|password|sandi|passphrase|pin)\s*["']?\s*[:=]\s*["']?)[^\s"',;]{3,}/gi, '$1[disamarkan]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email disamarkan]'],
  [/(?<![\w.:])(?:\+?62|0)8\d[\d\s-]{6,13}\d\b/g, '[nomor HP disamarkan]'],
  [/\b[A-Za-z0-9+/_-]{40,}={0,2}(?![A-Za-z0-9])/g, '[data panjang disamarkan]'],
];

/** Removes known key values first, then anything that looks like a secret or personal contact. */
export function scrubSecrets(text: string, knownSecrets: (string | undefined)[] = []): string {
  let out = text;
  for (const s of knownSecrets) if (s && s.length >= 6) out = out.split(s).join('[kunci disamarkan]');
  for (const [re, rep] of SECRET_PATTERNS) out = out.replace(re, rep);
  return out;
}

export type ReportInput = {
  version: string; platform: string; arch: string; osRelease: string; ramGB: number; freeRamGB: number; cpu: string;
  locale?: string; uptimeHours?: number;
  settings: Record<string, unknown>;
  activity: { at: string; label: string; status: string; detail: string }[];
  blackBox?: string[];
  health?: string;
  results: TestResults;
  extra?: string;
};

const SAFE_SETTING = /^(groqFreeChat|groqFreeStt|routerEnabled|ollamaModel|ghostMode|guardianLevel|bargeIn|handsFree|ttsEngine|voiceEngine|language|theme|cloudAgent|mcpServer|camera|terminal|screenRead|autoSpeak|wakeWord|contextMode|meetingMode|.*Enabled)$/;

export function buildProblemReport(r: ReportInput, knownSecrets: (string | undefined)[] = [], now = new Date()): string {
  const fails = Object.entries(r.results).filter(([, v]) => v.status === 'fail');
  const counts = { ok: 0, fail: 0, skip: 0 } as Record<StepStatus, number>;
  for (const v of Object.values(r.results)) counts[v.status]++;
  const settings = Object.entries(r.settings)
    .filter(([k, v]) => SAFE_SETTING.test(k) && (typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && v.length <= 60)))
    .map(([k, v]) => `  ${k}: ${String(v)}`);
  const lines = [
    'ABUD OS · Laporan Masalah',
    `Dibuat: ${now.toISOString()}`,
    '',
    '== Perangkat ==',
    `Versi ABUD: ${r.version}`,
    `Sistem: ${r.platform === 'darwin' ? 'macOS' : r.platform === 'win32' ? 'Windows' : r.platform} ${r.osRelease} (${r.arch})`,
    `CPU: ${r.cpu}`,
    `RAM: ${r.ramGB.toFixed(1)} GB (bebas ${r.freeRamGB.toFixed(1)} GB)`,
    ...(r.uptimeHours !== undefined ? [`Komputer menyala: ${r.uptimeHours.toFixed(1)} jam`] : []),
    ...(r.locale ? [`Bahasa sistem: ${r.locale}`] : []),
    '',
    '== Hasil uji akhir ==',
    `Berhasil ${counts.ok} · Gagal ${counts.fail} · Dilewati ${counts.skip}`,
    ...(fails.length ? fails.map(([id, v]) => `- GAGAL [${id}] ${v.section} → ${v.text}${v.note ? `\n    Catatan: ${v.note}` : ''}\n    Waktu: ${v.at}`) : ['(tidak ada langkah gagal)']),
    '',
    '== Pengaturan (tanpa kunci) ==',
    ...(settings.length ? settings : ['  (kosong)']),
    '',
    '== Status layanan ==',
    r.health?.trim() || '(belum ada data)',
    '',
    '== Aktivitas terakhir ==',
    ...r.activity.slice(0, 60).map((a) => `${a.at} [${a.status}] ${a.label}: ${a.detail}`),
    '',
    '== Black Box (tindakan terakhir) ==',
    ...(r.blackBox?.length ? r.blackBox.slice(-40) : ['(kosong)']),
    ...(r.extra ? ['', '== Lainnya ==', r.extra] : []),
    '',
    'Laporan ini tidak berisi API key, token, email, atau nomor HP. Periksa dulu sebelum dibagikan.',
  ];
  return scrubSecrets(lines.join('\n'), knownSecrets);
}

export function reportFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `ABUD-Laporan-Masalah-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.txt`;
}

export function isStepResult(v: unknown): v is StepResult {
  const o = v as StepResult;
  return !!o && typeof o === 'object' && (o.status === 'ok' || o.status === 'fail' || o.status === 'skip')
    && typeof o.note === 'string' && typeof o.at === 'string' && typeof o.text === 'string' && typeof o.section === 'string';
}

export function loadResults(raw: string): TestResults {
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const out: TestResults = {};
    if (v && typeof v === 'object') for (const [k, r] of Object.entries(v)) if (/^[0-9a-z]{1,12}$/.test(k) && isStepResult(r)) out[k] = r;
    return out;
  } catch { return {}; }
}
