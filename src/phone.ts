import { HandsFreeCapture, isPauseCommand } from "./voice";
import { AudioEngine, speechChunks } from "./audio";
import { mobileMode, tryUnlockAudio } from "./mobile-capabilities";
const el = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const status = (text: string) => (el("status").textContent = text);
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
  item.textContent = (role === "user" ? "Lo: " : "ABUD: ") + text;
  el("messages").append(item);
  item.scrollIntoView({ block: "nearest" });
}
async function call<T>(method: string, input?: unknown): Promise<T> {
  const res = await fetch("/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ method, input }),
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
 if(!token||!file||file.size<1||file.size>8*1024*1024){out.textContent="Pilih file 1 byte sampai 8 MiB.";return;}
 button.disabled=true;out.textContent="Menyiapkan file…";
 try{const bytes=new Uint8Array(await file.arrayBuffer()),sha256=await hashFile(bytes);if(op!==uploadEpoch||!token)return;out.textContent="Mengirim…";await call("mobileUpload",{name:file.name,size:bytes.length,base64:base64(bytes),sha256});if(op!==uploadEpoch||!token)return;out.textContent="File menunggu di PC. Pilih Simpan file dari HP di ABUD.";picker.value="";}
 catch(e){if(op===uploadEpoch)out.textContent=(e as Error).message;}finally{if(op===uploadEpoch)button.disabled=false;}
};
el("sharedDownload").onclick=async()=>{
 const op=++fileEpoch,button=el<HTMLButtonElement>("sharedDownload"),out=el("fileStatus");button.disabled=true;out.textContent="Memuat file…";
 try{const file=await call<{name:string;size:number;base64:string;sha256:string}>("mobileFile");if(op!==fileEpoch||!token)return;
 if(file.size>8*1024*1024||file.base64.length>12*1024*1024)throw Error("File terlalu besar.");
 const bytes=Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));if(bytes.length!==file.size||await hashFile(bytes)!==file.sha256)throw Error("Integritas file tidak cocok.");if(op!==fileEpoch||!token)return;
 const url=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));const a=document.createElement("a");a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);out.textContent="Unduhan diminta: "+file.name;
 }catch(e){if(op===fileEpoch)out.textContent=(e as Error).message;}finally{if(op===fileEpoch)button.disabled=false;}
};
el("dashboardRefresh").onclick=async()=>{
 const button=el<HTMLButtonElement>("dashboardRefresh"),output=el("dashboardOutput"),op=++dashboardEpoch;
 button.disabled=true;output.textContent="Memuat…";
 const line=(text:string)=>{const p=document.createElement("p");p.textContent=text;output.append(p);};
 const date=(v:string|number)=>new Date(v).toLocaleString();
 try{const d=await call<Dashboard>("mobileDashboard");if(op!==dashboardEpoch||!token)return;output.replaceChildren();line("Agenda · "+d.calendarState+" · "+date(d.at));for(const e of d.events)line(e.title+"\n"+date(e.start)+" – "+date(e.end));if(!d.events.length)line("Tidak ada agenda yang ditampilkan.");line("Antrean · "+(d.paused===null?"tidak tersedia":d.paused?"dijeda":"aktif; eksekusi dijeda saat pairing"));for(const t of d.tasks)line(t.title+"\n"+t.kind+" · "+t.status+" · "+date(t.due));if(!d.tasks.length)line("Tidak ada tugas yang ditampilkan.");line(d.shared?"File dibagikan: "+d.shared.name:"Belum ada file yang dibagikan.");}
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
  el("listen").textContent = "Mulai ngobrol";
  if (token) await call("stop").catch(() => {});
  status("Mikrofon berhenti.");
}
async function send(text: string, op: number, inputMode: "voice" | "text", playback: boolean) {
  message("user", text);
  status("ABUD sedang berpikir…");
  const answer = await call<string>("chat", { chatId, text, inputMode });
  if (op !== epoch) return;
  message("assistant", answer);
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
    el("pair").hidden = true;
    el("controls").hidden = false;
    el<HTMLInputElement>("token").value = "";
    status("Terhubung. " + capabilities.explanation);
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
  el("listen").textContent = "Berhenti dengarkan";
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
      el("listen").textContent = "Mulai ngobrol";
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
  el("controls").hidden = true;
  el("pair").hidden = false;
  el("messages").replaceChildren();
  status("Terputus.");
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && token) void stop();
});
window.addEventListener("pagehide", () => {
  capture.stop();
  engine.stop();
});
