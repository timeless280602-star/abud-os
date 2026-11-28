import { useEffect, useState } from "react";
import type { API, Activity, State } from "../shared/contracts";

interface Step { at: number; chatId: string; label: string; status: string }
interface ContextMeta { id: string; kind: string; source: string; privacy: string; visible: boolean; items: number; createdAt: number; request?: string }

const statusLabel: Record<string, string> = { running: "berjalan", success: "berhasil", unverified: "belum terverifikasi", failed: "gagal", done: "selesai", cancelled: "dibatalkan" };
const kindLabel: Record<string, string> = { "email-list": "Daftar email", email: "Email", calendar: "Agenda", drive: "Drive", tasks: "Tugas", contacts: "Kontak", youtube: "YouTube", document: "Dokumen", research: "Riset", article: "Artikel", report: "Laporan", screen: "Layar", clipboard: "Clipboard", answer: "Jawaban" };

/** Live view of what the agent actually did (task steps + activity log) and what it currently knows (context hub). */
export function AgentCenter({ api, steps, chatId, activity, state, provider }: { api?: API; steps: Step[]; chatId: string; activity: Activity[]; state: State; provider: string }) {
  const [ctx, setCtx] = useState<ContextMeta[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!api || !chatId) { setCtx([]); return; }
    let alive = true;
    void api.call<ContextMeta[]>("contextList", chatId).then((v) => { if (alive) setCtx(v); }).catch(() => { if (alive) setCtx([]); });
    return () => { alive = false; };
  }, [api, chatId, steps.length, tick]);
  const recent = [...steps].reverse().slice(0, 24);
  return (
    <div className="agent-center">
      <section className="panel">
        <header><h2>AKTIVITAS AGENT · LANGSUNG</h2><span>{state.toUpperCase()}{provider ? " · " + provider.toUpperCase() : ""}</span></header>
        {recent.length ? (
          <ol className="ledger">
            {recent.map((s, i) => (
              <li key={s.at + ":" + i}>
                <span className={"st " + s.status} aria-hidden="true" />
                <span>{s.label}<br /><small>{statusLabel[s.status] ?? s.status} · {new Date(s.at).toLocaleTimeString("id-ID")}{s.chatId !== chatId ? " · percakapan lain" : ""}</small></span>
                <span className="pill">{statusLabel[s.status] ?? s.status}</span>
              </li>
            ))}
          </ol>
        ) : <p className="empty" style={{ padding: 16 }}>Belum ada langkah agent di sesi ini. Langkah yang benar-benar dijalankan akan muncul di sini, lengkap dengan statusnya.</p>}
        <header><h2>RIWAYAT TINDAKAN</h2><span>{activity.length} EVENT</span></header>
        <ol className="ledger">
          {activity.slice(0, 12).map((a) => (
            <li key={a.id}><span className={"st " + a.status} aria-hidden="true" /><span>{a.label}<br /><small>{a.detail.slice(0, 140)}</small></span><span className="pill">{a.status}</span></li>
          ))}
        </ol>
      </section>
      <section className="panel">
        <header><h2>KONTEKS AKTIF · PERCAKAPAN INI</h2><span>{ctx.length} OBSERVASI</span></header>
        <div className="ctx-list">
          {ctx.length ? ctx.slice().reverse().map((c) => (
            <div className="ctx-item" key={c.id}>
              <div><b>{kindLabel[c.kind] ?? c.kind}</b>{c.visible ? " · sedang tampil" : ""}<br /><small>{c.source} · {c.items} item · {Math.max(0, Math.round((Date.now() - c.createdAt) / 60000))} menit lalu{c.request ? " · “" + c.request + "”" : ""}</small></div>
              <span className={"pill " + c.privacy}>{c.privacy === "private" ? "privat · lokal" : "publik"}</span>
            </div>
          )) : <p className="empty">ABUD belum memegang observasi untuk percakapan ini. Hasil tool (email, agenda, riset) akan tercatat di sini selama 15 menit, hanya di memori, dan tidak dikirim ke cloud.</p>}
          {!!ctx.length && api && <button type="button" onClick={() => void api.call("contextClear", chatId).then(() => setTick((t) => t + 1))}>Lupakan konteks percakapan ini</button>}
        </div>
      </section>
    </div>
  );
}
