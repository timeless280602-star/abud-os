import { useEffect, useState } from "react";
import { Check, Loader2, X, Minus, Circle, Download } from "lucide-react";
import type { API, SetupProgress, SetupStep } from "../shared/contracts";

const GB = 2 ** 30, MB = 2 ** 20;
const size = (n: number) => (n >= GB ? (n / GB).toFixed(2) + " GB" : Math.round(n / MB) + " MB");

/** Percent only when the source reported a real byte total; otherwise the bar is indeterminate. */
export function stepPercent(s: SetupStep) {
  if (s.status === "done") return 100;
  if (!s.total || s.completed === undefined) return undefined;
  return Math.max(0, Math.min(100, Math.floor((s.completed / s.total) * 100)));
}

function StepIcon({ status }: { status: SetupStep["status"] }) {
  if (status === "done") return <Check size={14} aria-hidden="true" />;
  if (status === "running") return <Loader2 size={14} className="setup-spin" aria-hidden="true" />;
  if (status === "failed") return <X size={14} aria-hidden="true" />;
  if (status === "skipped") return <Minus size={14} aria-hidden="true" />;
  return <Circle size={10} aria-hidden="true" />;
}

const statusText: Record<SetupStep["status"], string> = { pending: "Menunggu", running: "Berjalan", done: "Selesai", failed: "Gagal", skipped: "Dilewati" };

export function SetupPanel({ api }: { api?: API }) {
  const [progress, setProgress] = useState<SetupProgress | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!api) return;
    // The panel may mount after setup started: fetch the current state once, then follow events.
    void api.call<SetupProgress | null>("setupStatus").then((p) => p && setProgress(p)).catch(() => {});
    return api.subscribe((e) => {
      if (e.type !== "setup") return;
      setProgress(e.progress);
      if (e.progress.active) setDismissed(null);
      else setCancelling(false);
    });
  }, [api]);

  if (!progress || dismissed === progress.startedAt) return null;
  const done = progress.steps.filter((s) => s.status === "done").length;
  const failedCount = progress.steps.filter((s) => s.status === "failed").length;
  const failed = failedCount > 0;
  const elapsed = Math.round(((progress.finishedAt ?? Date.now()) - progress.startedAt) / 1000);

  return (
    <section className={`setup-panel${progress.active ? " is-active" : ""}${failed ? " has-failed" : ""}`} aria-label="Progres setup komponen" aria-live="polite">
      <header>
        <Download size={16} aria-hidden="true" />
        <div>
          <strong>{progress.active ? "Menginstal komponen ABUD" : progress.cancelled ? "Setup dibatalkan" : failed ? "Setup selesai dengan masalah" : "Setup selesai"}</strong>
          <small>
            {progress.active
              ? `Langkah ${Math.min(done + 1, progress.steps.length)} dari ${progress.steps.length}`
              : `${done} selesai${failedCount ? `, ${failedCount} gagal` : ""} dari ${progress.steps.length} langkah · ${elapsed} dtk`}
          </small>
        </div>
      </header>
      <ol>
        {progress.steps.map((s) => {
          const pct = stepPercent(s);
          return (
            <li key={s.id} className={`setup-step setup-step--${s.status}`}>
              <span className="setup-step__icon" title={statusText[s.status]}><StepIcon status={s.status} /></span>
              <div className="setup-step__body">
                <div className="setup-step__row">
                  <span className="setup-step__label">{s.label}</span>
                  <span className="setup-step__state">{pct !== undefined && s.status === "running" ? `${pct}%` : statusText[s.status]}</span>
                </div>
                {s.status === "running" && (
                  <div className={`setup-bar${pct === undefined ? " setup-bar--indeterminate" : ""}`} role="progressbar" aria-label={s.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                    <span style={pct === undefined ? undefined : { width: pct + "%" }} />
                  </div>
                )}
                {s.detail && <p className="setup-step__detail">{s.detail}{s.status === "running" && s.total && s.completed !== undefined && !s.detail.includes("/") ? ` · ${size(s.completed)} / ${size(s.total)}` : ""}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {!progress.active && <p className="setup-panel__summary">{progress.message}</p>}
      <footer>
        {progress.active ? (
          <button type="button" disabled={cancelling || !api} onClick={() => { setCancelling(true); void api?.call("setupCancel").catch(() => setCancelling(false)); }}>
            {cancelling ? "Membatalkan…" : "Batalkan"}
          </button>
        ) : (
          <button type="button" onClick={() => setDismissed(progress.startedAt)}>Tutup</button>
        )}
      </footer>
    </section>
  );
}
