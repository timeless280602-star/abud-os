// Observable progress for consented dependency setup. Only real progress is reported:
// byte counts come from Ollama's streaming pull; steps without a measurable total stay indeterminate.
import type { SetupProgress, SetupStep } from '../shared/contracts';

export class SetupTracker {
  private state: SetupProgress;
  private lastEmit = 0;
  private pending?: ReturnType<typeof setTimeout>;
  constructor(steps: { id: string; label: string }[], private emit: (p: SetupProgress) => void, private now = Date.now, private throttleMs = 200) {
    this.state = { active: true, steps: steps.map((s) => ({ ...s, status: 'pending' })), message: 'Menyiapkan komponen…', startedAt: now() };
    this.flush();
  }
  snapshot(): SetupProgress { return { ...this.state, steps: this.state.steps.map((s) => ({ ...s })) }; }
  private step(id: string): SetupStep {
    const s = this.state.steps.find((x) => x.id === id);
    if (!s) throw Error(`Unknown setup step ${id}`);
    return s;
  }
  private flush() {
    if (this.pending) { clearTimeout(this.pending); this.pending = undefined; }
    this.lastEmit = this.now();
    this.emit(this.snapshot());
  }
  /** Byte updates are throttled; status changes are emitted immediately. */
  private changed(immediate: boolean) {
    if (immediate || this.now() - this.lastEmit >= this.throttleMs) { this.flush(); return; }
    this.pending ??= setTimeout(() => this.flush(), this.throttleMs);
  }
  start(id: string, detail?: string) { const s = this.step(id); s.status = 'running'; s.detail = detail; delete s.completed; delete s.total; this.state.message = s.label; this.changed(true); }
  detail(id: string, detail: string) { this.step(id).detail = detail; this.changed(false); }
  bytes(id: string, completed: number, total: number, detail?: string) {
    const s = this.step(id);
    if (!(Number.isFinite(total) && total > 0 && Number.isFinite(completed) && completed >= 0)) return;
    s.total = total; s.completed = Math.min(completed, total); if (detail) s.detail = detail;
    this.changed(false);
  }
  done(id: string, detail?: string) { const s = this.step(id); s.status = 'done'; s.detail = detail ?? s.detail; if (s.total) s.completed = s.total; this.changed(true); }
  fail(id: string, error: string) { const s = this.step(id); s.status = 'failed'; s.detail = error; this.changed(true); }
  skip(id: string, why: string) { const s = this.step(id); s.status = 'skipped'; s.detail = why; this.changed(true); }
  finish(message: string, cancelled = false) {
    for (const s of this.state.steps) if (s.status === 'pending' || s.status === 'running') { s.status = 'skipped'; s.detail = cancelled ? 'Dibatalkan.' : s.detail ?? 'Tidak dijalankan.'; }
    this.state.active = false; this.state.message = message; this.state.finishedAt = this.now(); if (cancelled) this.state.cancelled = true;
    this.flush();
  }
}

export function formatBytes(n: number) {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n >= 2 ** 30) return (n / 2 ** 30).toFixed(2) + ' GB';
  if (n >= 2 ** 20) return (n / 2 ** 20).toFixed(0) + ' MB';
  return Math.round(n / 1024) + ' KB';
}
