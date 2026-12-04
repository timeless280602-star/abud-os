import { HandsFreeCapture, isPauseCommand } from "./voice";
import { AudioEngine, speechChunks } from "./audio";
import { mobileMode, tryUnlockAudio } from "./mobile-capabilities";
import * as sync from "./sync-client";
import { forgetIdentity, loadIdentity, pair, pairingFromHash, prepareKeys, signedHeaders, type Identity } from "./connect-client";
const el = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const status = (text: string) => (el("status").textContent = text);
let identity: Identity | undefined;
let token = "",
  chatId = "",
  epoch = 0,
  wanted = false,
  busy = false;
const capture = new HandsFreeCapture(() => {}),
  engine = new AudioEngine(() => {});
const capabilities = mobileMode({
  secure: window.isSecureContext,
  microphone: typeof navigator.mediaDevices?.getUserMedia === "function",
  webAudio: typeof AudioContext !== "undefined",
  audioWorklet: typeof AudioWorkletNode !== "undefined" && typeof AudioContext !== "undefined" && "audioWorklet" in AudioContext.prototype,
});
el<HTMLButtonElement>("listen").disabled = !capabilities.voice;
el<HTMLInputElement>("read").disabled = !capabilities.playback;
el<HTMLInputElement>("read").checked = capabilities.playback;
el("capability").textContent = capabilities.explanation;
function message(role: string, text: string) {
  const item = document.createElement("div");
  item.className = "message " + role;
  item.dir = "auto";
  item.textContent = text;
  const list = el("messages");
  list.append(item);
  list.scrollTop = list.scrollHeight;
}
/** The mic button is an icon: its state is announced through aria, not by replacing its content. */
function micState(on: boolean) {
  const b = el("listen");
  b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", on ? "Berhenti dengarkan" : "Mulai ngobrol pakai suara");
  el("chatState").textContent = on ? "Mendengarkan…" : "Terhubung ke PC";
}
// Grow the composer with the text, and send with Enter (Shift+Enter for a new line) on hardware keyboards.
{
  const t = el<HTMLTextAreaElement>("text");
  t.addEventListener("input", () => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 220) + "px"; });
  t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(hover: hover)").matches) { e.preventDefault(); el<HTMLFormElement>("form").requestSubmit(); } });
}
let session = false;
const connected = () => session;
function enterControls() {
  session = true;
  el("pair").hidden = true;
  el("trusted").hidden = true;
  el("pairNew").hidden = true;
  el("controls").hidden = false;
  status("Terhubung. " + capabilities.explanation);
  el("sync").hidden = !!token || !identity;
  el("pcControl").hidden = !!token || !identity;
  el("approvals").hidden = !!token || !identity;
  if (!token && identity) void approvalsRefresh();
  if (!token && identity) void syncNow();
}
async function call<T>(method: string, input?: unknown): Promise<T> {
  const body = JSON.stringify({ method, input });
  const auth: Record<string, string> = token ? { Authorization: "Bearer " + token } : identity ? await signedHeaders(identity, "POST", "/api", body) : {};
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "PC tidak merespons");
  return data.value;
}
type Dashboard={shared:{name:string;size:number}|null;at:number;calendarState:string;paused:boolean|null;tasks:{title:string;kind:string;due:number;status:string;runs:number}[];events:{title:string;start:string;end:string}[]};
let dashboardEpoch=0;
let fileEpoch=0;
let uploadEpoch=0;
async function hashFile(bytes:Uint8Array<ArrayBuffer>){if(!crypto.subtle)throw Error("HTTPS terpercaya diperlukan untuk verifikasi file.");return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");}
el("uploadSend").onclick=async()=>{
 const op=++uploadEpoch,button=el<HTMLButtonElement>("uploadSend"),out=el("uploadStatus"),picker=el<HTMLInputElement>("uploadFile"),file=picker.files?.[0];
 if(!connected()||!file||file.size<1||file.size>8*1024*1024){out.textContent="Pilih file 1 byte sampai 8 MiB.";return;}
 button.disabled=true;out.textContent="Menyiapkan file…";
 try{const bytes=new Uint8Array(await file.arrayBuffer()),sha256=await hashFile(bytes);if(op!==uploadEpoch||!connected())return;out.textContent="Mengirim…";await call("mobileUpload",{name:file.name,size:bytes.length,base64:base64(bytes),sha256});if(op!==uploadEpoch||!connected())return;out.textContent="Terkirim. File tersimpan di Downloads/ABUD di PC.";picker.value="";}
 catch(e){if(op===uploadEpoch)out.textContent=(e as Error).message;}finally{if(op===uploadEpoch)button.disabled=false;}
};
el("sharedDownload").onclick=async()=>{
 const op=++fileEpoch,button=el<HTMLButtonElement>("sharedDownload"),out=el("fileStatus");button.disabled=true;out.textContent="Memuat file…";
 try{const file=await call<{name:string;size:number;base64:string;sha256:string}>("mobileFile");if(op!==fileEpoch||!connected())return;
 if(file.size>8*1024*1024||file.base64.length>12*1024*1024)throw Error("File terlalu besar.");
 const bytes=Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));if(bytes.length!==file.size||await hashFile(bytes)!==file.sha256)throw Error("Integritas file tidak cocok.");if(op!==fileEpoch||!connected())return;
 const url=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));const a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);out.textContent="Unduhan diminta: "+file.name;
 }catch(e){if(op===fileEpoch)out.textContent=(e as Error).message;}finally{if(op===fileEpoch)button.disabled=false;}
};
el("dashboardRefresh").onclick=async()=>{
 const button=el<HTMLButtonElement>("dashboardRefresh"),output=el("dashboardOutput"),op=++dashboardEpoch;
 button.disabled=true;output.textContent="Memuat…";
 const line=(text:string)=>{const p=document.createElement("p");p.textContent=text;output.append(p);};
 const date=(v:string|number)=>new Date(v).toLocaleString();
 try{const d=await call<Dashboard>("mobileDashboard");if(op!==dashboardEpoch||!connected())return;output.replaceChildren();line("Agenda · "+d.calendarState+" · "+date(d.at));for(const e of d.events)line(e.title+"\n"+date(e.start)+" – "+date(e.end));if(!d.events.length)line("Tidak ada agenda yang ditampilkan.");line("Antrean · "+(d.paused===null?"tidak tersedia":d.paused?"dijeda":"aktif; eksekusi dijeda saat pairing"));for(const t of d.tasks)line(t.title+"\n"+t.kind+" · "+t.status+" · "+date(t.due));if(!d.tasks.length)line("Tidak ada tugas yang ditampilkan.");line(d.shared?"File dibagikan: "+d.shared.name:"Belum ada file yang dibagikan.");}
 catch(e){if(op===dashboardEpoch)output.textContent=(e as Error).message;}
 finally{if(op===dashboardEpoch)button.disabled=false;}
};
function base64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
async function stop() {
  wanted = false;
  epoch++;
  capture.stop();
  engine.stop();
  busy = false;
  micState(false);
  if (connected()) await call("stop").catch(() => {});
  status("Mikrofon berhenti.");
}
async function send(text: string, op: number, inputMode: "voice" | "text", playback: boolean) {
  message("user", text);
  status("ABUD sedang berpikir…");
  const answer = await call<string>("chat", { chatId, text, inputMode });
  if (op !== epoch) return;
  message("assistant", answer);
  notifyHidden(answer);
  if (playback && el<HTMLInputElement>("read").checked) {
    try {
      for (const part of speechChunks(answer)) {
        if (op !== epoch) return;
        status("ABUD berbicara…");
        const out = await call<{ audio: string }>("tts", part);
        if (op !== epoch) return;
        await engine.play(
          Uint8Array.from(atob(out.audio), (x) => x.charCodeAt(0)),
          0.8,
          "",
        );
      }
    } catch (e) {
      status("Jawaban tersedia. Suara gagal: " + (e as Error).message);
      return;
    }
  }
  status("Siap membantu.");
}
el("connect").onclick = async () => {
  const button = el<HTMLButtonElement>("connect");
  button.disabled = true;
  try {
    if (!window.isSecureContext) throw Error(capabilities.explanation);
    token = el<HTMLInputElement>("token").value.trim();
    if (!/^[a-f0-9]{48}$/.test(token))
      throw Error("Salin kode pairing lengkap dari PC.");
    chatId = await call<string>("newChat");
    el<HTMLInputElement>("token").value = "";
    enterControls();
  } catch (e) {
    token = "";
    status((e as Error).message);
  } finally {
    button.disabled = false;
  }
};
el("listen").onclick = async () => {
  if (wanted) {
    await stop();
    return;
  }
  if (busy || !capabilities.voice) return;
  const op = ++epoch;
  wanted = true;
  busy = true;
  micState(true);
  try {
    const playback = await tryUnlockAudio(el<HTMLInputElement>("read").checked, () => engine.unlock());
    while (wanted && op === epoch) {
      const audio = await capture.listen("", 0.018, 1100, () =>
        status("Mendengarkan…"),
      );
      if (op !== epoch) break;
      status("Mengenali ucapan…");
      const text = await call<string>("transcribe", {
        audio: base64(audio.bytes),
        mime: audio.mime,
      });
      if (op !== epoch) break;
      if (isPauseCommand(text)) {
        await stop();
        break;
      }
      await send(text, op, "voice", playback);
      if (op !== epoch) break;
      await new Promise((r) => setTimeout(r, 650));
    }
  } catch (e) {
    if (op === epoch) status((e as Error).message);
  } finally {
    if (op === epoch) {
      wanted = false;
      busy = false;
      capture.stop();
      micState(false);
    }
  }
};
el("stop").onclick = () => void stop();
el("form").onsubmit = async (event) => {
  event.preventDefault();
  const input = el<HTMLTextAreaElement>("text"),
    text = input.value.trim();
  if (!text) return;
  const stopping = stop();
  const unlocking = tryUnlockAudio(el<HTMLInputElement>("read").checked && capabilities.playback, () => engine.unlock());
  const op = ++epoch;
  busy = true;
  input.value = "";
  input.style.height = "auto";
  try {
    await stopping;
    const playback = await unlocking;
    if (op !== epoch) return;
    await send(text, op, "text", playback);
  } catch (e) {
    if (op === epoch) status((e as Error).message);
  } finally {
    if (op === epoch) busy = false;
  }
};
el("disconnect").onclick = async () => {
  await stop();
  uploadEpoch++;el("uploadStatus").textContent="";el<HTMLInputElement>("uploadFile").value="";el<HTMLButtonElement>("uploadSend").disabled=false;
  fileEpoch++;el("fileStatus").textContent="";el<HTMLButtonElement>("sharedDownload").disabled=false;
  dashboardEpoch++;el("dashboardOutput").replaceChildren();el<HTMLButtonElement>("dashboardRefresh").disabled=false;el<HTMLDetailsElement>("dashboard").open=false;
  token = "";
  chatId = "";
  session = false;
  el("controls").hidden = true;
  showStart();
  el("messages").replaceChildren(Object.assign(document.createElement("p"), { className: "empty", textContent: "Ketik pesan, atau ketuk mikrofon lalu bicara." }));
  el<HTMLDetailsElement>("sync").open = false;
  el<HTMLDetailsElement>("pcControl").open = false;
  el<HTMLDetailsElement>("more").open = false;
  el("pcActions").replaceChildren();
  status("Terputus.");
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && connected()) void stop();
});
window.addEventListener("pagehide", () => {
  capture.stop();
  engine.stop();
});

// ABUD Connect: trusted device pairing (QR) and reconnect without a session code.
function showStart() {
  el("pairNew").hidden = true;
  el("trusted").hidden = !identity;
  el("pair").hidden = false;
  if (identity) el("trustedName").textContent = "Perangkat tepercaya: " + identity.name;
}
el("trustedConnect").onclick = async () => {
  const button = el<HTMLButtonElement>("trustedConnect");
  button.disabled = true;
  try {
    if (!identity) throw Error("Belum dipasangkan.");
    token = "";
    chatId = await call<string>("newChat");
    enterControls();
  } catch (e) { status((e as Error).message); } finally { button.disabled = false; }
};
el("forget").onclick = async () => {
  await forgetIdentity().catch(() => {});
  await sync.forgetSync();
  identity = undefined;
  showStart();
  status("Kunci perangkat ini dihapus dari HP. Cabut juga di daftar perangkat PC.");
};

// ABUD Connect sync: cached copy of tasks, reminders and chats; writes are queued while offline.
const TASK_ACTION: Record<string, { action: "pause" | "resume" | "cancel"; label: string }[]> = {
  queued: [{ action: "pause", label: "Jeda" }, { action: "cancel", label: "Batal" }],
  running: [{ action: "pause", label: "Jeda" }, { action: "cancel", label: "Batal" }],
  paused: [{ action: "resume", label: "Lanjut" }, { action: "cancel", label: "Batal" }],
};
const TASK_STATUS: Record<string, string> = { queued: "antre", running: "berjalan", paused: "dijeda", completed: "selesai", failed: "gagal", interrupted: "terputus", cancelled: "dibatalkan" };
function li(text: string) { const x = document.createElement("li"); x.textContent = text; return x; }
async function renderSync() {
  const items = await sync.cached(), queued = await sync.pending();
  const when = (t: number) => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  const tasks = items.filter((i) => i.kind === "task").sort((a, b) => (a.data.due ?? 0) - (b.data.due ?? 0));
  el("syncTasks").replaceChildren(...(tasks.length ? tasks.map((t) => {
    const row = li(t.data.title + " · " + (TASK_STATUS[t.data.status] ?? t.data.status) + (t.data.due ? " · " + when(t.data.due) : ""));
    for (const a of TASK_ACTION[t.data.status] ?? []) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = a.label;
      b.disabled = queued.some((w) => w.op === "taskControl" && w.id === t.id);
      b.onclick = async () => { await sync.enqueue({ opId: sync.opId(), op: "taskControl", id: t.id, action: a.action, version: t.version }); await syncNow(); };
      row.append(" ", b);
    }
    return row;
  }) : [li("Tidak ada tugas.")]));
  const rem = items.filter((i) => i.kind === "reminder").sort((a, b) => a.data.due - b.data.due);
  const waiting = queued.filter((w) => w.op === "reminderAdd").map((w) => li((w as { title: string }).title + " · menunggu terkirim"));
  el("syncReminders").replaceChildren(...rem.map((r) => li(r.data.title + " · " + when(r.data.due) + (r.data.fired ? " · selesai" : ""))), ...waiting);
  if (!rem.length && !waiting.length) el("syncReminders").append(li("Tidak ada pengingat."));
  // RC32 (MEM-11): read-only copy of ABUD's memory; change it on the PC ("/memory set …").
  const facts = items.filter((i) => i.kind === "fact").sort((a, b) => String(a.data.topic).localeCompare(String(b.data.topic)));
  el("syncFacts").replaceChildren(...(facts.length ? facts.map((f) => li(f.data.topic + ": " + f.data.value)) : [li("Belum ada memori yang dibagikan (butuh izin Memori pribadi).")]));
  const chats = items.filter((i) => i.kind === "conversation").sort((a, b) => b.data.updated - a.data.updated);
  el("syncChats").replaceChildren(...(chats.length ? chats.map((c) => {
    const d = document.createElement("details"), s2 = document.createElement("summary");
    s2.textContent = c.data.title || "Tanpa judul"; d.append(s2);
    for (const m of c.data.messages ?? []) { const p = document.createElement("p"); p.dir = "auto"; p.textContent = (m.role === "user" ? "Lo: " : "ABUD: ") + m.content; d.append(p); }
    const here = document.createElement("button"); here.type = "button"; here.textContent = "Lanjutkan di HP";
    here.onclick = () => continueHere(c.id, c.data.title, c.data.messages ?? [], "");
    const pc = document.createElement("button"); pc.type = "button"; pc.textContent = "Lanjutkan di PC";
    pc.onclick = async () => { try { await call("handoffToPc", { chatId: c.id }); el("syncStatus").textContent = "Dikirim ke PC. Buka ABUD di PC untuk melanjutkan."; } catch (e) { el("syncStatus").textContent = (e as Error).message; } };
    d.append(here, " ", pc);
    const x = document.createElement("li"); x.append(d); return x;
  }) : [li("Belum ada percakapan yang dibagikan (butuh izin Memori pribadi).")]));
}
// F19: open a PC conversation here and keep talking in it; the PC holds the one shared history.
function continueHere(id: string, title: string, messages: { role: string; content: string }[], from: string) {
  chatId = id;
  el("messages").replaceChildren(Object.assign(document.createElement("p"), { className: "empty", textContent: "Ketik pesan, atau ketuk mikrofon lalu bicara." }));
  const head = document.createElement("div"); head.className = "message system"; head.textContent = (from ? "Diteruskan dari PC: " : "Melanjutkan: ") + (title || "percakapan");
  el("messages").append(head);
  for (const m of messages.slice(-10)) message(m.role === "user" ? "user" : "assistant", m.content);
  status("Lanjutkan percakapan ini. Jawaban tersimpan di PC.");
}
let syncing = false;
async function syncNow() {
  if (syncing || !identity || token) return;
  syncing = true; const button = el<HTMLButtonElement>("syncNow"); button.disabled = true;
  const out: string[] = [];
  try {
    out.push(...await sync.flush(call));
    const r = await sync.pull(call);
    out.push(r.full ? "Disinkron penuh dari PC." : r.changed ? r.changed + " perubahan dari PC." : "Sudah terbaru.");
    const h = await call<{ chatId: string; title: string; messages: { role: string; content: string }[] } | null>("handoffPull").catch(() => null);
    if (h) { continueHere(h.chatId, h.title, h.messages, "pc"); out.push("Percakapan dari PC dibuka."); }
  } catch (e) { out.push((e as Error).message + " Menampilkan salinan terakhir."); }
  finally { syncing = false; button.disabled = false; }
  el("syncStatus").textContent = out.join(" ");
  await renderSync().catch(() => {});
}
el("syncNow").onclick = () => void syncNow();
el<HTMLFormElement>("reminderForm").onsubmit = async (e) => {
  e.preventDefault();
  const title = el<HTMLInputElement>("reminderTitle").value.trim(), due = new Date(el<HTMLInputElement>("reminderDue").value).getTime();
  if (!title || !Number.isFinite(due)) return;
  if (due <= Date.now()) { el("syncStatus").textContent = "Waktu pengingat harus di masa depan."; return; }
  await sync.enqueue({ opId: sync.opId(), op: "reminderAdd", title, due });
  el<HTMLFormElement>("reminderForm").reset();
  await syncNow();
};

// Remote PC control: a fixed set of actions, only with the "Kontrol PC terbatas" permission.
const PC_LABEL: Record<string, string> = { lock: "Kunci layar", volume_up: "Volume +", volume_down: "Volume −", mute: "Bisukan", play_pause: "Putar/Jeda", emergency_stop: "Emergency Stop ABUD" };
type PcStatus = { platform: string; actions: string[]; locked: boolean; busy: boolean; uptimeS: number; freeMemGiB: number; totalMemGiB: number };
async function pcRefresh() {
  try {
    const s = await call<PcStatus>("pcControl", { action: "status" });
    const os = s.platform === "win32" ? "Windows" : s.platform === "darwin" ? "macOS" : s.platform;
    el("pcStatus").textContent = `${os} · RAM bebas ${s.freeMemGiB}/${s.totalMemGiB} GiB · menyala ${Math.floor(s.uptimeS / 3600)} jam` + (s.locked ? " · ABUD terkunci" : s.busy ? " · ABUD sedang bekerja" : "");
    el("pcActions").replaceChildren(...s.actions.map((a) => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = PC_LABEL[a] ?? a; b.dataset.action = a;
      if (a === "emergency_stop") b.className = "danger";
      let armed = 0;
      b.onclick = async () => {
        if (a === "emergency_stop" && Date.now() - armed > 4000) { armed = Date.now(); b.textContent = "Ketuk lagi untuk menghentikan ABUD"; return; }
        b.disabled = true;
        try { const r = await call<{ message: string }>("pcControl", { action: a }); el("pcStatus").textContent = r.message; }
        catch (e) { el("pcStatus").textContent = (e as Error).message; }
        finally { b.disabled = false; b.textContent = PC_LABEL[a] ?? a; armed = 0; }
      };
      return b;
    }));
  } catch (e) { el("pcStatus").textContent = (e as Error).message; el("pcActions").replaceChildren(); }
}
// Guardian approvals (P2.4): actions waiting for the owner, answered here or on the PC. Level 4 only on the PC.
type Approval = { id: string; tool: string; level: number; label: string; args: string; expiresAt: number; phoneAllowed: boolean };
let approvalsSeen = "";
async function approvalsRefresh() {
  if (!session || token || !identity) return;
  let items: Approval[];
  try { items = (await call<{ items: Approval[] }>("approvals")).items; }
  catch (e) { el("approvalStatus").textContent = (e as Error).message; el("approvalList").replaceChildren(); el("approvalCount").textContent = ""; return; }
  el("approvalCount").textContent = items.length ? `(${items.length})` : "";
  el("approvalStatus").textContent = items.length ? "ABUD menunggu jawabanmu:" : "Tidak ada tindakan yang menunggu.";
  const key = items.map((i) => i.id).join();
  if (key && key !== approvalsSeen) { el<HTMLDetailsElement>("more").open = true; el<HTMLDetailsElement>("approvals").open = true; try { navigator.vibrate?.(150); } catch { /* optional */ } }
  approvalsSeen = key;
  el("approvalList").replaceChildren(...items.map((i) => {
    const li = document.createElement("li");
    const head = document.createElement("b"); head.textContent = `${i.tool} · level ${i.level} (${i.label})`;
    const args = document.createElement("small"); args.textContent = i.args;
    const left = document.createElement("small"); left.textContent = ` · sisa ${Math.max(0, Math.round((i.expiresAt - Date.now()) / 1000))} dtk`;
    const row = document.createElement("div"); row.className = "pc-grid";
    const answer = (allow: boolean) => async () => {
      row.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try { await call("approvalDecide", { id: i.id, allow }); el("approvalStatus").textContent = allow ? "Disetujui. ABUD melanjutkan di PC." : "Ditolak. Tindakan tidak dijalankan."; }
      catch (e) { el("approvalStatus").textContent = (e as Error).message; }
      void approvalsRefresh();
    };
    const no = document.createElement("button"); no.type = "button"; no.className = "ghost"; no.textContent = "Tolak"; no.onclick = answer(false);
    row.append(no);
    if (i.phoneAllowed) { const yes = document.createElement("button"); yes.type = "button"; yes.textContent = "Izinkan sekali"; yes.onclick = answer(true); row.append(yes); }
    else { const only = document.createElement("small"); only.textContent = "Level 4: setujui hanya di PC."; row.append(only); }
    li.append(head, document.createElement("br"), args, left, row);
    return li;
  }));
}
el("approvals").addEventListener("toggle", () => { if (el<HTMLDetailsElement>("approvals").open) void approvalsRefresh(); });
setInterval(() => { if (document.visibilityState === "visible") void approvalsRefresh(); }, 5000);
el("pcControl").addEventListener("toggle", () => { if (el<HTMLDetailsElement>("pcControl").open) void pcRefresh(); });
void (async () => {
  const p = pairingFromHash(location.hash);
  // The QR secret must not stay in the address bar, history or a shared screenshot.
  if (location.hash) history.replaceState(null, "", location.pathname);
  identity = window.isSecureContext && crypto.subtle && typeof indexedDB !== "undefined" ? await loadIdentity() : undefined;
  showStart();
  if (!p) return;
  if (!window.isSecureContext || !crypto.subtle) { status(capabilities.explanation); return; }
  const prepared = await prepareKeys();
  el("pairNew").hidden = false;
  el("pair").hidden = true;
  el("trusted").hidden = true;
  el("fp").textContent = prepared.fingerprint;
  el<HTMLInputElement>("deviceName").value = /iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) ? "iPad" : /Android/.test(navigator.userAgent) ? "HP Android" : "Browser";
  el("pairSend").onclick = async () => {
    const button = el<HTMLButtonElement>("pairSend");
    button.disabled = true;
    status("Menunggu persetujuan di PC… Cocokkan sidik jari.");
    try {
      identity = await pair(p, el<HTMLInputElement>("deviceName").value.trim(), prepared);
      token = "";
      chatId = await call<string>("newChat");
      enterControls();
    } catch (e) { status((e as Error).message); button.disabled = false; }
  };
})();
setInterval(() => { if (document.visibilityState === "visible") void syncNow(); }, 30000);

// XDV-06: installable on Android (home-screen app), "Share to ABUD" from other apps, and a notification when a
// reply arrives while the app is in the background. Shared text only fills the box; the owner presses send.
try { if ("serviceWorker" in navigator && isSecureContext) void navigator.serviceWorker.register("/sw.js").catch(() => undefined); } catch { /* optional */ }
{
  const q = new URLSearchParams(location.search), shared = [q.get("title"), q.get("text"), q.get("url")].filter((v): v is string => !!v && !!v.trim());
  if (shared.length) {
    const t = el<HTMLTextAreaElement>("text");
    t.value = [...new Set(shared.map((v) => v.trim()))].join("\n").slice(0, 12000);
    history.replaceState(null, "", "/");
    status("Teks dari aplikasi lain sudah diisi. Hubungkan ke PC lalu tekan kirim.");
  }
}
function notifyHidden(answer: string) {
  try {
    if (!document.hidden || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const body = answer.replace(/\s+/g, " ").slice(0, 140);
    void navigator.serviceWorker?.getRegistration().then((r) => { if (r) void r.showNotification("ABUD", { body, icon: "/abud-brand.png", tag: "abud-reply" }); else new Notification("ABUD", { body }); });
  } catch { /* optional */ }
}
for (const id of ["connect", "trustedConnect"]) el(id).addEventListener("click", () => { try { if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission(); } catch { /* optional */ } });
