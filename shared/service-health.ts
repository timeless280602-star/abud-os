// RC32 (PRO-07): a quiet heartbeat for the services ABUD leans on (local Ollama, 9Router, Groq, the MCP server,
// the phone link). Only services the owner turned on are checked. The Inbox hears about a change of state, not
// every check: a service counts as down after two failed checks in a row, and recovery is reported once.

export type ServiceName = 'ollama' | '9router' | 'groq' | 'mcp' | 'phone';
export type Probe = { name: ServiceName; check: () => Promise<boolean> };
export type HealthChange = { name: ServiceName; state: 'down' | 'up'; detail: string };
type Row = { ok: boolean; fails: number; down: boolean; checkedAt?: string };

export const SERVICE_LABEL: Record<ServiceName, string> = {
  ollama: 'Ollama (AI lokal)', '9router': '9Router', groq: 'Groq', mcp: 'Server MCP ABUD', phone: 'Koneksi HP',
};
const HINT: Record<ServiceName, string> = {
  ollama: 'Buka aplikasi Ollama atau jalankan "ollama serve".',
  '9router': 'Pastikan 9Router berjalan dan alamatnya di Settings benar.',
  groq: 'Cek internet atau API key Groq di Settings. ABUD tetap bisa pakai AI lain yang aktif.',
  mcp: 'Matikan lalu nyalakan lagi Server MCP di Settings; mungkin port 8765 dipakai aplikasi lain.',
  phone: 'Buka lagi halaman ABUD di HP atau pindai ulang QR.',
};

export class HealthTracker {
  private rows = new Map<ServiceName, Row>();
  constructor(private failLimit = 2, private clock = () => new Date()) {}
  /** Feed one result; returns a change only when the service crosses into down or back up. */
  observe(name: ServiceName, ok: boolean): HealthChange | undefined {
    const r = this.rows.get(name) ?? { ok: true, fails: 0, down: false };
    r.ok = ok; r.checkedAt = this.clock().toISOString();
    r.fails = ok ? 0 : r.fails + 1;
    let change: HealthChange | undefined;
    if (!r.down && r.fails >= this.failLimit) { r.down = true; change = { name, state: 'down', detail: HINT[name] }; }
    else if (r.down && ok) { r.down = false; change = { name, state: 'up', detail: 'Sudah tersambung lagi.' }; }
    this.rows.set(name, r);
    return change;
  }
  /** Services no longer configured are forgotten, so turning one off never reports it as down. */
  keepOnly(names: ServiceName[]) { for (const k of [...this.rows.keys()]) if (!names.includes(k)) this.rows.delete(k); }
  snapshot(): { name: ServiceName; label: string; ok: boolean; down: boolean; checkedAt?: string }[] {
    return [...this.rows.entries()].map(([name, r]) => ({ name, label: SERVICE_LABEL[name], ok: r.ok, down: r.down, checkedAt: r.checkedAt }));
  }
}

/** Runs every probe with a time limit; a probe that throws or hangs counts as a failure. */
export async function runProbes(probes: Probe[], tracker: HealthTracker, timeoutMs = 8000): Promise<HealthChange[]> {
  tracker.keepOnly(probes.map((p) => p.name));
  const results = await Promise.all(probes.map(async (p) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([p.check().then(Boolean), new Promise<boolean>((r) => { timer = setTimeout(() => r(false), timeoutMs); })]);
    } catch { return false; } finally { if (timer) clearTimeout(timer); }
  }));
  return probes.map((p, i) => tracker.observe(p.name, results[i])).filter((c): c is HealthChange => !!c);
}

export function healthReport(rows: ReturnType<HealthTracker['snapshot']>): string {
  if (!rows.length) return 'Belum ada layanan yang dipantau. ABUD hanya memeriksa layanan yang kamu nyalakan (Ollama, 9Router, Groq, Server MCP, HP).';
  const at = (s?: string) => s ? new Date(s).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-';
  return 'Status layanan ABUD:\n' + rows.map((r) => `- ${r.label}: ${r.down ? 'mati' : r.ok ? 'jalan' : 'gagal sekali, dicek lagi'} (dicek ${at(r.checkedAt)})`).join('\n');
}

export function healthQuestion(raw: string): boolean {
  return /^(?:(?:abud|bud)[,\s]+)?(?:cek\s+|lihat\s+)?(?:status|kesehatan)\s+(?:layanan|servis|service|koneksi)(?:\s+abud)?[?.!]*$/i.test(String(raw ?? '').trim());
}
