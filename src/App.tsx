import {decodeLocalResult,decodeContextAnswer,localSpeech} from "../shared/local-result";
import {workspaceIntent} from "../shared/workspace-context";
import {inQuietHours} from "../shared/routine";
import { meetingIntent, meetingReply } from "../shared/meeting-voice";
import { ScreenshotViewer } from "./ScreenshotViewer";
import { screenCommand } from "./screen-command";
import { GoogleWorkspacePanel } from "./GoogleWorkspacePanel";
import { SecretaryPanel } from "./SecretaryPanel";
import { MeetingPanel } from "./MeetingPanel";
import { HomePanel } from "./HomePanel";
import { InboxPanel } from "./InboxPanel";
import { MissionPanel } from "./MissionPanel";
import { ModeChip } from "./ModeChip";
import { StudioPanel } from "./StudioPanel";
import { TrustedDevicesPanel } from "./TrustedDevicesPanel";
import { ReauthPrompt } from "./ReauthPrompt";
import { MacSetup } from "./MacSetup";
import { ApprovalBar, GuardianLogPanel } from "./ApprovalCenter";
import { SkillsPanel } from "./SkillsPanel";
import { UsagePanel } from "./UsagePanel";
import { VoiceStatusPanel } from "./VoiceStatusPanel";
import { SafeUpdatePanel } from "./SafeUpdatePanel";
import { FinalTestPanel } from "./FinalTestPanel";
import { OfflineAiPanel } from "./OfflineAiPanel";
import { MemoryTransferPanel } from "./MemoryTransferPanel";
import { VoicePrintPanel } from "./VoicePrintPanel";
import { CameraPanel } from "./CameraPanel";
import { BotsPanel } from "./BotsPanel";
import { McpServerPanel } from "./McpServerPanel";
import { FileSearchPanel } from "./FileSearchPanel";
import { Core3D } from "./core3d/Core3D";
import { SetupPanel } from "./SetupPanel";
import { AgentCenter } from "./AgentCenter";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Home,
  MessageSquare,
  Activity as ActivityIcon,
  Settings,
  Mic,
  Send,
  Square,
  Plus,
  Trash2,
  Download,
  Folder,
  FileText,
  ChevronRight,
  Volume2,
  ShieldCheck,
  Cpu,
  Wifi,
  Radio,
  Command,
  Check,
  ArrowUpRight,
  LayoutDashboard, ClipboardCheck, Globe, Monitor, Layers, SlidersHorizontal, Lock, Bot, Palette, Lightbulb, Inbox as InboxIcon, PenLine,
} from "lucide-react";
import type {
  API,
  Snapshot,
  State,
  Metrics,
  Preferences,
  PhoneStatus,
} from "../shared/contracts";
import { defaults } from "../shared/contracts";
import { AudioEngine, speechChunks } from "./audio";
import { appendDictation } from "./dictation";
import { HandsFreeCapture, isPauseCommand, PlaybackEchoGuard } from "./voice";
import { LiveTranscriber } from "./live-transcript";
import { matchVoice, wavSamples, type VoicePrint } from "../shared/speaker";
import { VoiceSession, type VoiceState, SpeechMemory, VOICE_STATE_LABEL, voiceStateFor, bargeInThreshold, classifyInterruption, speechPlan, SpeechStream } from "./voice-session";
declare global {
  interface Window {
    abud?: API;
  }
}
const api = window.abud;
const labels: Record<State, string> = {
  idle: "Siap membantu",
  listening: "Mendengarkan",
  transcribing: "Mengenali ucapan",
  thinking: "Sedang berpikir",
  speaking: "Sedang berbicara",
  executing: "Menjalankan tindakan",
  error: "Perlu perhatian",
};
const Panel = ({
  title,
  tag,
  children,
  className = "",
}: {
  title: string;
  tag?: string;
  children: ReactNode;
  className?: string;
}) => (
  <section className={"panel " + className}>
    <header>
      <h2>{title}</h2>
      <span>{tag ?? "///"}</span>
    </header>
    {children}
  </section>
);
function Core({ state, reduced, bins }: { state: State; reduced: boolean; bins: number[] }) {
  const level = !reduced && (state === "listening" || state === "speaking") ? Math.min(1, Math.max(0, ...bins)) : 0;
  return (
    <div className={`core ${state} ${reduced ? "reduced" : ""}`} style={{"--voice-level": level} as React.CSSProperties}>
      <svg className="rings" viewBox="0 0 500 500" aria-hidden="true">
        <circle className="ticks" cx="250" cy="250" r="234" />
        <circle className="orbit" cx="250" cy="250" r="215" />
        <circle className="orbit second" cx="250" cy="250" r="199" />
        <circle className="hairline" cx="250" cy="250" r="185" />
        <path
          className="cross"
          d="M250 5v45 M250 450v45 M5 250h45 M450 250h45"
        />
      </svg>
      <div className="sphere">
        <div className="mesh mesh-one" />
        <div className="mesh mesh-two" />
        <div className="sphere-label">
          <span className="tiny">PERSONAL INTELLIGENCE</span>
          <strong>ABUD</strong>
          <span className="core-sub">YOUR WORLD. CONNECTED.</span>
          <div className="core-line" />
        </div>
      </div>
      <span className="orb-code top">NEURAL INTERFACE / 01</span>
      <span className="orb-code bottom">{state.toUpperCase()} · ABUD CORE</span>
    </div>
  );
}
export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState("home");
  const [meetingVoiceStart,setMeetingVoiceStart]=useState(false);
  const [safetyStatus,setSafetyStatus]=useState<{locked:boolean;reason:string}|null>(null);
  const safetyLocked=useRef(true), captureEpoch=useRef(0);
  const applySafety=(value:{locked:boolean;reason:string})=>{
    safetyLocked.current=value.locked;setSafetyStatus(value);
    if(!value.locked)return;
    captureEpoch.current++;startupAttempted.current=true;wanted.current=false;generation.current++;
    voiceMeetingPending.current=false;meetingDue.current=false;setMeetingVoiceStart(false);setHandsFree(false);
    handsCapture.current?.stop();interruptCapture.current.stop();engine.current?.stop();interruption.current=null;echoGuard.current.clear();interruptionOnset.current=-Infinity;
    busy.current=false;recording.current=false;pendingMic.current=false;hold.current=false;setDictating(false);
    if(screenTimer.current)clearTimeout(screenTimer.current);
    if(screenRecorder.current?.state==="recording")screenRecorder.current.stop();
    screenStream.current?.getTracks().forEach(t=>t.stop());setScreenRec(false);setRecordRequest(null);
    setState("idle");visibleReport.current="";setLocalReport("");setLastHeard("");setNotice(value.reason);
  };
  const [diagnostics,setDiagnostics]=useState<string>("");
  const voiceMeetingPending=useRef(false),meetingDue=useRef(false);

  const [transcriptOnly,setTranscriptOnly]=useState(false);
  const [imagePreview,setImagePreview]=useState<{src:string;chatId:string;messageId:string}|null>(null);
  const [screenRec,setScreenRec]=useState(false);
  const [recordRequest,setRecordRequest]=useState<{chatId:string;seconds:number}|null>(null);
  const [videoChat,setVideoChat]=useState("");
  const captureStarting=useRef(false);
  const [recordedVideo,setRecordedVideo]=useState<Blob | null>(null);
  const [videoUrl,setVideoUrl]=useState("");
  const screenRecorder=useRef<MediaRecorder | null>(null);
  const screenStream=useRef<MediaStream | null>(null);
  const screenTimer=useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(()=>{if(!recordedVideo){setVideoUrl("");return;}const url=URL.createObjectURL(recordedVideo);setVideoUrl(url);return ()=>URL.revokeObjectURL(url);},[recordedVideo]);
  useEffect(()=>()=>{screenStream.current?.getTracks().forEach(t=>t.stop());if(screenTimer.current)clearTimeout(screenTimer.current);},[]);
  const [state, setState] = useState<State>("idle");
  const [activeProvider,setActiveProvider]=useState<string>("");
  const [taskStep,setTaskStep]=useState<{chatId:string;count:number;max:number;label:string;status:string}|null>(null);
  // P4 avatar: a Guardian request waiting for the owner changes the core; level 4 (send/delete/pay) more strongly.
  const [approvalSignal,setApprovalSignal]=useState<"none"|"waiting"|"critical">("none");
  useEffect(()=>{
    if(!api)return;
    const load=()=>void api.call<{items:{level:number}[]}>("approvals").then(r=>setApprovalSignal(r.items.some(i=>i.level>=4)?"critical":r.items.length?"waiting":"none")).catch(()=>undefined);
    load();
    return api.subscribe(e=>{if(e.type==="approvals")load();});
  },[]);
  const [stepLog,setStepLog]=useState<{at:number;chatId:string;label:string;status:string}[]>([]);
  const [lastFinished,setLastFinished]=useState<{label:string;status:string}|null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [chatId, setChatId] = useState("");
  const [text, setText] = useState("");
  const [dictating,setDictating]=useState(false);
  const [stream, setStream] = useState("");
  const [notice, setNotice] = useState("");
  const [handoffTargets, setHandoffTargets] = useState<{ id: string; name: string }[]>([]);
  const [handoffTarget, setHandoffTarget] = useState("");
  const [incoming, setIncoming] = useState<{ chatId: string; title: string; device: string } | null>(null);
  useEffect(() => { if (tab === "chat" && api) void api.call<{ id: string; name: string }[]>("handoffTargets").then((t) => { setHandoffTargets(t); setHandoffTarget((cur) => t.some((d) => d.id === cur) ? cur : t[0]?.id ?? ""); }, () => setHandoffTargets([])); }, [tab]);
  const [localReport,setLocalReport]=useState("");
  const [localReportChatId,setLocalReportChatId]=useState("");
  const [contextReply,setContextReply]=useState<{chatId:string;text:string}|null>(null);
  const visibleReport=useRef("");
  const [handsFree, setHandsFree] = useState(false);
  const [greeting, setGreeting] = useState("");
  const [lastHeard, setLastHeard] = useState("");
  // RC30 live subtitle while the owner speaks (Groq Whisper on the audio so far; final transcript unchanged).
  const [liveCaption, setLiveCaption] = useState("");
  const liveTranscriber = () => {
    setLiveCaption("");
    if (!api || !snapshot?.preferences.liveTranscript || !snapshot?.preferences.groqFreeStt) return undefined;
    return new LiveTranscriber((clip) => api.call<string>("transcribePartial", clip), setLiveCaption);
  };
  const interruption = useRef<Promise<{
    bytes: Uint8Array;
    mime: "audio/wav";
  } | null> | null>(null);
  const interruptCapture = useRef(new HandsFreeCapture(() => {}));
  const echoGuard = useRef(new PlaybackEchoGuard());
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const voiceRef = useRef<VoiceSession | null>(null);
  if (!voiceRef.current) voiceRef.current = new VoiceSession(undefined, (v) => setVoiceState(v));
  const voice = voiceRef as { current: VoiceSession };
  const speechMemory = useRef(new SpeechMemory());
  // RC25 streaming speech for the answer being written right now (only when Auto-read is on).
  const live = useRef<{ op: number; chatId: string; stream: SpeechStream; provider: boolean; chain: Promise<void>; prefs: Preferences } | null>(null);
  const [bargeMs, setBargeMs] = useState<ReturnType<VoiceSession["latencyStats"]>>({ count: 0 });
  useEffect(() => { voice.current.to(voiceStateFor(state), "app"); }, [state]);
  const interruptionOnset = useRef(-Infinity);
  const phoneMode = useRef(false);
  const desktopTaskRef = useRef(false);
  const wanted = useRef(false);
  const startupAttempted = useRef(false);
  const startingHands = useRef(false);
  const handsCapture = useRef<HandsFreeCapture | null>(null);
  if (!handsCapture.current)
    handsCapture.current = new HandsFreeCapture(setBinsSafe);
  function setBinsSafe(value: number[]) {
    setBins(value);
  }
  const [bins, setBins] = useState<number[]>(Array(40).fill(0));
  const [clock, setClock] = useState(new Date());
  const [online, setOnline] = useState(navigator.onLine);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [query, setQuery] = useState("");
  const generation = useRef(0);
  const busy = useRef(false);
  const recording = useRef(false);
  const pendingMic = useRef(false);
  const hold = useRef(false);
  const selectedId = useRef("");
  const chatEnd = useRef<HTMLDivElement>(null);
  const engine = useRef<AudioEngine | null>(null);
  if (!engine.current) engine.current = new AudioEngine(setBins);
  const refresh = async () => {
    if (api) {
      const s = await api.call<Snapshot>("snapshot");
      phoneMode.current = (await api.call<PhoneStatus>("phoneStatus")).enabled;
      if(phoneMode.current){visibleReport.current="";setLocalReport("");}
      setSnapshot(s);
      return s;
    }
  };
  const run = async <T,>(work: () => Promise<T>) => {
    try {
      return await work();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Operasi gagal");
    }
  };
  useEffect(() => {
    void run(refresh);
    if(api)void api.call<{locked:boolean;reason:string}>("emergencyStatus").then(applySafety).catch(e=>setNotice(String(e)));
    if (api)
      void api
        .call<Metrics>("metrics")
        .then(setMetrics)
        .catch(() => {});
    const off = api?.subscribe((e) => {
      if(e.type==="emergency")applySafety(e);
      if(e.type==="handoff")setIncoming({chatId:e.chatId,title:e.title,device:e.device});
      if(e.type==="meetingReady"&&wanted.current){meetingDue.current=true;if(recording.current)handsCapture.current?.stop();}
      if (e.type === "desktopTask") desktopTaskRef.current = e.active;
      if(e.type==="provider")setActiveProvider(e.provider.toUpperCase());
      if(e.type==="taskStep"){setTaskStep(e.status==="done"?null:e);setStepLog(l=>[...l.slice(-59),{at:Date.now(),chatId:e.chatId,label:e.label,status:e.status}]);if(e.status!=="running"){setLastFinished({label:e.label,status:e.status});window.setTimeout(()=>setLastFinished(x=>x&&x.label===e.label?null:x),1600);}}
      if (e.type === "changed") void run(refresh);
      if (e.type === "state" && (e.state !== "idle" || phoneMode.current))
        setState(e.state);
      if (e.type === "delta" && e.chatId === selectedId.current)
        setStream((s) => s + e.text);
      // Streaming speech starts only once a model is answering (a provider event), never for local command output.
      if (e.type === "provider" && live.current) live.current.provider = true;
      if (e.type === "delta" && live.current?.provider && e.chatId === live.current.chatId) {
        const lv = live.current, chunks = lv.stream.push(e.text);
        if (chunks.length) lv.chain = lv.chain.then(() => (interruption.current || lv.op !== generation.current ? undefined : speakChunks(chunks, lv.op, lv.prefs, false, true))).catch(() => {});
      }
      if (e.type === "wake" && e.status === "detected")
        window.dispatchEvent(new Event("abud-wake"));
      if (e.type === "hotkey") window.dispatchEvent(new Event("abud-mic"));
    });
    const timer = setInterval(() => {
      setClock(new Date());
      if (api)
        void api
          .call<Metrics>("metrics")
          .then(setMetrics)
          .catch(() => {});
    }, 2000);
    const network = () => setOnline(navigator.onLine);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    const visibility = () => {
      if (document.hidden && !desktopTaskRef.current) {
        wanted.current = false;
        voiceMeetingPending.current=false;meetingDue.current=false;void api?.call("meetingVoiceCancel").catch(()=>{});
        setHandsFree(false);
        handsCapture.current?.stop();
        interruptCapture.current.stop();
        generation.current++;
        busy.current = false;
        recording.current = false;
        pendingMic.current = false;
        setDictating(false);
        engine.current?.stop();
        if (!phoneMode.current) void api?.call("stop");
        setState("idle");
      }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      off?.();
      clearInterval(timer);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      document.removeEventListener("visibilitychange", visibility);
      wanted.current = false;
      handsCapture.current?.stop();
      interruptCapture.current.stop();
      engine.current?.stop();
    };
  }, []);
  useEffect(() => {
    selectedId.current = chatId;
    if(visibleReport.current!==chatId){visibleReport.current="";setLocalReport("");}
  }, [chatId]);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "instant" });
  }, [stream, snapshot?.conversations, tab]);
  const stop = async () => {
    startupAttempted.current = true;
    if(voiceMeetingPending.current){voiceMeetingPending.current=false;void api?.call("meetingVoiceCancel").catch(()=>{});}
    meetingDue.current=false;
    wanted.current = false;
    setHandsFree(false);
    handsCapture.current?.stop();
    interruptCapture.current.stop();
    interruption.current = null;
    interruptionOnset.current = -Infinity;
    echoGuard.current.clear();
    generation.current++;
    recording.current = false;
    pendingMic.current = false;
    setDictating(false);
    engine.current?.stop();
    await api?.call("stop");
    busy.current = false;
    setState("idle");
  };
  const speak = (content: string, token: number, p: Preferences, privateLocal=false) =>
    speakChunks(speechPlan(speechChunks(content)), token, p, privateLocal);
  /** Plays chunks with TTS prefetch and one echo-aware barge-in listener for the whole turn. */
  const speakChunks = async (chunks: string[], token: number, p: Preferences, privateLocal=false, streaming=false) => {
    if (p.muted || !chunks.length) return;
    const tts = (chunk: string) => api!.call<Uint8Array>(privateLocal?"ttsLocal":streaming?"ttsStream":"tts", chunk);
    let interrupted = false;
    let captured: Promise<{ bytes: Uint8Array; mime: "audio/wav" } | null> | null = null;
    let index = 0;
    speechMemory.current.set([], chunks[chunks.length - 1], privateLocal);
    setState("speaking");
    voice.current.to("speaking", "tts");
    if (wanted.current && p.bargeIn) {
      // Echo-aware gate: while ABUD talks, the mic must beat a floor that rises with ABUD's own output level.
      const base = Math.min(0.08, p.voiceThreshold * 1.7);
      captured = interruptCapture.current
        .listen(p.inputDevice, base, p.silenceMs, () => {}, (lagMs) => {
          if (token !== generation.current || !wanted.current || interrupted) return;
          interrupted = true;
          voice.current.speechOnset(performance.now() - lagMs);
          voice.current.to("interrupted", "barge-in");
          engine.current!.stop();
          const ms = voice.current.playbackStopped();
          if (ms !== undefined) setBargeMs(voice.current.latencyStats());
          interruptionOnset.current = performance.now() - lagMs;
          speechMemory.current.set(chunks.slice(index), chunks[index] ?? "", privateLocal);
          setState("listening");
          voice.current.to("listening", "barge-in capture");
        }, () => bargeInThreshold(base, engine.current?.outputRms() ?? 0, 0.4))
        .catch(() => null);
    }
    try {
      let next: Promise<Uint8Array> | null = tts(chunks[0]);
      for (index = 0; index < chunks.length; index++) {
        if (token !== generation.current || interrupted) break;
        const bytes = await next!;
        // Prefetch the following chunk while this one plays, so there is no gap between sentences.
        next = index + 1 < chunks.length ? tts(chunks[index + 1]) : null;
        next?.catch(() => {});
        if (token !== generation.current || interrupted) break;
        const chunk = chunks[index];
        await engine.current!.play(bytes, p.volume, p.outputDevice, () => {
          if (token === generation.current) echoGuard.current.begin(chunk, performance.now());
        });
        if (token === generation.current) echoGuard.current.end(performance.now());
      }
      if (interrupted && token === generation.current && wanted.current) {
        interruption.current = captured;
        return;
      }
    } finally {
      if (token === generation.current) {
        echoGuard.current.end(performance.now());
        if (!interruption.current) interruptCapture.current.stop();
      }
    }
  };
  const send = async (value = text, token?: number) => {
    if (!api || !value.trim() || safetyLocked.current || (token===undefined&&(dictating||pendingMic.current))) return false;
    if (phoneMode.current) {
      setNotice("Mode HP aktif. Matikan pairing untuk ngobrol dari PC.");
      return false;
    }
    if (token === undefined) {startupAttempted.current = true;setLastHeard("");}
    if (token === undefined && wanted.current) await stop();
    if (busy.current && token === undefined) return;
    busy.current = true;
    const op = token ?? ++generation.current;
    setNotice("");
    setStream("");
    setText("");
    setState("thinking");
    try {
      let id = selectedId.current;
      if (!id) {
        id = await api.call<string>("newChat");
        setChatId(id);
        selectedId.current = id;
      }
      if (op !== generation.current) return;
      // Confirmation phrases are never passed to an LLM or accepted out of context.
      if(token!==undefined&&wanted.current&&snapshot){
        const phase=meetingIntent(value);
        if(voiceMeetingPending.current){
          voiceMeetingPending.current=false;
          const reply=meetingReply(value);
          const result=await api.call<{kind:"join"|"observe"|"cancelled";message:string}>("meetingVoiceAnswer",reply==="yes"?value:"batal");
          setNotice(result.message);setGreeting(result.message);
          if(op!==generation.current)return false;
          if(result.kind==="observe"){
            wanted.current=false;setHandsFree(false);handsCapture.current?.stop();interruptCapture.current.stop();
            setMeetingVoiceStart(true);setTab("meeting");return true;
          }
          await speak(result.message,op,{...snapshot.preferences,bargeIn:false});return true;
        }
        if(phase){
          if(snapshot.preferences.muted||screenRec){setNotice("Aktifkan suara ABUD dan hentikan screen recorder dahulu.");return true;}
          const prompt=await api.call<string>("meetingVoicePrompt",phase);
          setNotice(prompt);setGreeting(prompt);
          try{await speak(prompt,op,{...snapshot.preferences,bargeIn:false});}
          catch(e){await api.call("meetingVoiceCancel");throw e;}
          if(op!==generation.current){await api.call("meetingVoiceCancel");return false;}
          voiceMeetingPending.current=true;return true;
        }
      }
      const intent=screenCommand(value);
      if(intent){
        const inputMode=token===undefined?"text":"voice";
        if(intent.kind==="start"){
          if(screenRecorder.current?.state==="recording"||captureStarting.current||recordRequest){setNotice("Selesaikan atau batalkan permintaan rekaman sebelumnya dulu.");return true;}
          await api.call("screenRecordingLog",{chatId:id,kind:"request",seconds:intent.seconds,text:value.trim(),inputMode});
          setRecordRequest({chatId:id,seconds:intent.seconds});
          wanted.current=false;setHandsFree(false);
        }else if(intent.kind==="stop"){
          if(screenRecorder.current?.state==="recording")screenRecorder.current.stop();
          else if(recordRequest){setRecordRequest(null);await api.call("screenRecordingLog",{chatId:recordRequest.chatId,kind:"cancel"});}
          else setNotice("Tidak ada rekaman aktif.");
          await api.call("screenRecordingLog",{chatId:id,kind:"stop",text:value.trim(),inputMode});
        }else await api.call("screenRecordingLog",{chatId:id,kind:"invalid",text:value.trim(),inputMode});
        return true;
      }
      const workspaceVisible=visibleReport.current===id;
      const privateIntent=workspaceIntent(value,workspaceVisible);
      const prefsNow = snapshot?.preferences;
      live.current = prefsNow?.autoRead && !prefsNow.muted ? { op, chatId: id, stream: new SpeechStream(speechChunks), provider: false, chain: Promise.resolve(), prefs: prefsNow } : null;
      let answer: string;
      try {
        answer = await api.call<string>("chat", {
          chatId: id,
          text: value.trim(),
          inputMode: token === undefined ? "text" : "voice",
          workspaceVisible,
        });
      } finally { if (live.current?.op === op && !live.current.stream.started) live.current = null; }
      const streamed = live.current?.op === op ? live.current : null;
      live.current = null;
      const updated = await refresh();
      setStream("");
      // Direct local actions return status without storing private dialog contents in chat.
      const last = updated?.conversations.find(c=>c.id===id)?.messages.at(-1);
      const local=decodeLocalResult(answer);
      const ctx=decodeContextAnswer(answer);
      if(op===generation.current&&local!==undefined){visibleReport.current=id;setLocalReport(local);setLocalReportChatId(id);setContextReply(null);setNotice("");}
      else if(op===generation.current&&ctx){setContextReply({chatId:id,text:ctx.text});setNotice("");}
      else if(op===generation.current){visibleReport.current="";setLocalReport("");setContextReply(null);if(answer&&(last?.role!=="assistant"||last.content!==answer))setNotice(answer);}
      if (op === generation.current && streamed) {
        // Part of the answer was already spoken while it was written: say only the rest, after what is playing.
        await streamed.chain;
        const rest = local === undefined && !ctx ? streamed.stream.finish(answer) : [];
        if (rest?.length && op === generation.current && !interruption.current) {
          try { await speakChunks(speechPlan(rest), op, streamed.prefs); } catch { if (op === generation.current) setNotice("Jawaban tersedia; pemutaran suara gagal."); }
        }
      } else if (op === generation.current && ctx && snapshot?.preferences.autoRead) {
        // Context answers can contain private data: always on-device TTS.
        try{await speak(ctx.spoken,op,snapshot.preferences,true);}catch{if(op===generation.current)setNotice("Jawaban tersedia; pemutaran suara gagal.");}
      } else if (op === generation.current && snapshot?.preferences.autoRead) {
        const short=local===undefined?undefined:privateIntent?local.slice(0,1500):localSpeech(local);
        try{await speak(short??(local===undefined?answer:"Hasil sudah tampil di workspace."),op,snapshot.preferences,short!==undefined);}
        catch{if(op===generation.current)setNotice("Hasil perintah sudah tersedia; pemutaran suara gagal.");}
      }
      return true;
    } catch (e) {
      if (op === generation.current) {
        setNotice(e instanceof Error ? e.message : "Percakapan gagal");
        setText(value);
        setState("error");
      }
      return false;
    } finally {
      if (op === generation.current) {
        busy.current = false;
        setState((s) => (s === "error" ? s : "idle"));
      }
      await refresh();
      if (op === generation.current) setStream("");
    }
  };
  const mic = async (mode: "hold" | "toggle" | "dictate") => {
    if (!api || tab === "meeting" || safetyLocked.current) return;
    if (phoneMode.current) {
      setNotice(
        "Mode HP aktif. Matikan pairing untuk memakai mikrofon PC.",
      );
      return;
    }
    if(mode==="dictate"&&(tab!=="home"&&tab!=="chat"||screenRec))return;
    if(mode==="dictate"&&busy.current&&!dictating&&!wanted.current)return;
    if (dictating&&!recording.current) return;
    if (!wanted.current&&recording.current) {
      engine.current!.finishRecording();
      return;
    }
    if (pendingMic.current) return;
    const stopping=stop();
    const op=generation.current;
    pendingMic.current=true;
    const draftOnly=mode==="dictate";
    setDictating(draftOnly);
    try {
      await stopping;
      if(op!==generation.current||safetyLocked.current||phoneMode.current)return;
      busy.current=true;
      const live = liveTranscriber();
      let record: Awaited<ReturnType<AudioEngine["record"]>>;
      try { record = await engine.current!.record(
        snapshot?.preferences.inputDevice ?? "",
        () => {
          recording.current = true;
          pendingMic.current = false;
          setState("listening");
          if (mode === "hold" && !hold.current)
            engine.current!.finishRecording();
        },
        live ? (read) => live.offer(read) : undefined,
      ); } finally { live?.stop(); setLiveCaption(""); }
      recording.current = false;
      if (op !== generation.current) return;
      setState("transcribing");
      const transcript = await api.call<string>(draftOnly?"dictate":"transcribe", record);
      if (op !== generation.current) return;
      if(draftOnly){
        setText(previous=>appendDictation(previous,transcript));
        setNotice("Dikte lokal selesai. Periksa draft sebelum mengirim; jika melampaui 12.000 karakter, draft sebelumnya dipertahankan.");
        return;
      }
      setText(transcript);
      setLastHeard(transcript);
      setNotice("Transkripsi: " + transcript);
      await send(transcript, op);
    } catch (e) {
      if (op === generation.current) {
        setNotice(e instanceof Error ? e.message : "Mikrofon tidak tersedia");
        setState("error");
      }
    } finally {
      if (op === generation.current) {
        recording.current = false;
        pendingMic.current = false;
        busy.current = false;
        setDictating(false);
        setState((s) => (s === "error" ? s : "idle"));
      }
    }
  };
  useEffect(() => {
    const listener = () => void mic("toggle");
    window.addEventListener("abud-mic", listener);
    return () => window.removeEventListener("abud-mic", listener);
  });
  useEffect(() => {
    const listener = () => void startConversation();
    window.addEventListener("abud-wake", listener);
    return () => window.removeEventListener("abud-wake", listener);
  });
  const startConversation = async (withGreeting = false) => {
    if (!api || safetyLocked.current || tab === "meeting" || wanted.current || startingHands.current || phoneMode.current || dictating || pendingMic.current)
      return;
    startingHands.current = true;
    try {
      await stop();
      if(safetyLocked.current)return;
      const op = generation.current;
      const config = snapshot;
      if (!config) return;
      const hello = `Halo ${config.preferences.nickname || ""}, gue ABUD. Gue siap bantu. Mau ngobrolin apa?`;
      if (withGreeting && config.preferences.greetOnStart && !inQuietHours(config.preferences)) {
        setGreeting(hello);
        if (
          config.preferences.localTts &&
          !config.preferences.muted
        ) {
          busy.current = true;
          try {
            await speak(hello, op, config.preferences);
          } catch (e) {
            if (op === generation.current)
              setNotice(
                "Sapaan suara gagal. " + (e instanceof Error ? e.message : ""),
              );
          } finally {
            if (op === generation.current) {
              busy.current = false;
              setState("idle");
            }
          }
        }
      }
      if (op !== generation.current) return;
      if (withGreeting && !config.preferences.handsFreeOnStart) return;
      wanted.current = true;
      setHandsFree(true);
      setNotice("");
      let unclear = 0;
      // RC30 (VOI-22): with "only my voice" on, other voices (people nearby, TV) are skipped before transcription.
      let ownerPrint: VoicePrint | null = null;
      if (config.preferences.ownerVoiceOnly) ownerPrint = await api!.call<VoicePrint | null>("voicePrintGet").catch(() => null);
      try {
        while (wanted.current && op === generation.current) {
          const pending = interruption.current;
          let onset = pending ? interruptionOnset.current : -Infinity;
          interruption.current = null;
          interruptionOnset.current = -Infinity;
          const interruptedAudio = pending ? await pending : null;
          if (!wanted.current || op !== generation.current) break;
          if(meetingDue.current){meetingDue.current=false;recording.current=false;const ok=await send("gabung meeting",op);if(!ok||op!==generation.current)break;await new Promise(resolve=>setTimeout(resolve,650));continue;}
          let audio;
          const handsLive = interruptedAudio ? undefined : liveTranscriber();
          try {audio =
            interruptedAudio ??
            (await handsCapture.current!.listen(
              config.preferences.inputDevice,
              config.preferences.voiceThreshold,
              config.preferences.silenceMs,
              () => {
                if (op === generation.current) {
                  recording.current = true;
                  setState("listening");
                }
              },
              () => { onset = performance.now(); },
              undefined,
              handsLive ? (read) => handsLive!.offer(read) : undefined,
            ));}catch(e){if(meetingDue.current&&wanted.current&&op===generation.current)continue;throw e;}
          finally{handsLive?.stop();setLiveCaption("");}
          if (!wanted.current || op !== generation.current) break;
          recording.current = false;
          if (ownerPrint && audio.mime === "audio/wav" && matchVoice(wavSamples(audio.bytes), ownerPrint).verdict === "other") {
            setNotice("Suara tadi tidak dikenali sebagai suara kamu, jadi diabaikan. Matikan \"hanya dengar suara saya\" kalau ini keliru.");
            continue;
          }
          busy.current = true;
          setState("transcribing");
          let transcript: string;
          try {
            transcript = await api.call<string>("transcribe", audio);
          } catch (e) {
            if (op !== generation.current) break;
            const message =
              e instanceof Error ? e.message : "Transkripsi gagal";
            if (
              /Tidak ada ucapan|Ucapan kurang jelas/.test(message) &&
              ++unclear < 3
            ) {
              setNotice(message);
              busy.current = false;
              continue;
            }
            throw e;
          }
          if (op !== generation.current) break;
          unclear = 0;
          if (echoGuard.current.matches(transcript, onset)) {
            setNotice("Gema suara ABUD diabaikan. Mendengarkan lagi.");
            busy.current = false;
            continue;
          }
          setLastHeard(transcript);
          // Talking over ABUD: control words are handled here and never reach the model.
          const intent = classifyInterruption(transcript);
          if (intent === "stop" || intent === "pause") {
            voice.current.to("listening", intent);
            setNotice(intent === "pause" ? "Oke, gue tunggu. Bilang \"lanjut\" kalau mau diteruskan." : "Oke, berhenti. Bilang \"lanjut\" atau \"ulang\" kalau perlu.");
            busy.current = false;
            continue;
          }
          if (intent === "resume" || intent === "repeat") {
            const again = intent === "resume" ? speechMemory.current.resume() : speechMemory.current.repeat();
            if (again) {
              setNotice("");
              try { await speakChunks(again.chunks, op, config.preferences, again.privateLocal); }
              catch { if (op === generation.current) setNotice("Pemutaran suara gagal."); }
              if (op !== generation.current) break;
              busy.current = false;
              if (!interruption.current) { setState("listening"); await new Promise((resolve) => setTimeout(resolve, 650)); }
              continue;
            }
          }
          if (intent === "cancel-task" && pending) {
            // Explicit cancel spoken over ABUD: abort the running task, keep the conversation open.
            await api.call("stop").catch(() => {});
            speechMemory.current.clear();
            setNotice("Oke, tugasnya gue batalin.");
            busy.current = false;
            continue;
          }
          if (isPauseCommand(transcript)) {
            setGreeting(
              "Oke, gue berhenti mendengarkan. Klik Mulai ngobrol kalau lo butuh gue lagi.",
            );
            await stop();
            break;
          }
          const ok = await send(transcript, op);
          if (!ok || op !== generation.current) break;
          // Avoid capturing the speaker's acoustic tail after playback finishes.
          if (!interruption.current)
            await new Promise((resolve) => setTimeout(resolve, 650));
        }
      } catch (e) {
        if (op === generation.current) {
          setNotice(e instanceof Error ? e.message : "Mikrofon tidak tersedia");
          setState("error");
        }
      } finally {
        if (op === generation.current) {
          wanted.current = false;
          if(voiceMeetingPending.current){voiceMeetingPending.current=false;void api.call("meetingVoiceCancel").catch(()=>{});}
          setHandsFree(false);
          handsCapture.current?.stop();
          interruptCapture.current.stop();
          recording.current = false;
          busy.current = false;
          setState((s) => (s === "error" ? s : "idle"));
        }
      }
    } finally {
      startingHands.current = false;
    }
  };
  useEffect(() => {
    if (!snapshot || !safetyStatus || safetyStatus.locked || startupAttempted.current || !api || tab !== "home") return;
    // Delay also lets React StrictMode mount/unmount settle before acquiring a device.
    const timer = setTimeout(() => {
      if (startupAttempted.current) return;
      startupAttempted.current = true;
      void startConversation(true);
    }, 500);
    return () => clearTimeout(timer);
  }, [snapshot, tab, safetyStatus]);
  useEffect(() => {
    if ((["settings","meeting"].includes(tab)||(dictating&&tab!=="home"&&tab!=="chat")) && !phoneMode.current) void stop();
  }, [tab]);
  const newChat = async () => {
    if (busy.current) return;
    const id = await api!.call<string>("newChat");
    selectedId.current = id;
    setChatId(id);
    setStream("");
    await refresh();
    setTab("chat");
  };
  const convo = snapshot?.conversations.find((c) => c.id === chatId);
  const captureDesktop = async () => { if(!api)return; await run(async()=>{let id=selectedId.current;if(!id){id=await api.call<string>("newChat");selectedId.current=id;setChatId(id);}await api.call("captureScreenshot",id);await refresh();}); };
  const recordDesktop = async (seconds=120, targetChat=selectedId.current) => {
    if(screenRecorder.current?.state==="recording"){screenRecorder.current.stop();return;}
    if(captureStarting.current||safetyLocked.current)return;
    const epoch=captureEpoch.current;
    captureStarting.current=true;
    setRecordRequest(null);
    const log=async(kind:"success"|"failed"|"cancel")=>{if(targetChat&&api)await run(async()=>{await api.call("screenRecordingLog",{chatId:targetChat,kind});await refresh();});};
    let capture:MediaStream|undefined;
    try {
      // Must be invoked directly from a click to preserve transient user activation.
      capture=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15},audio:false});
      if(epoch!==captureEpoch.current||safetyLocked.current){capture.getTracks().forEach(t=>t.stop());captureStarting.current=false;return;}
      screenStream.current=capture;
      const recorder=new MediaRecorder(capture,{mimeType:"video/webm",videoBitsPerSecond:1600000});
      const chunks:Blob[]=[];let size=0;let failure="";
      recorder.ondataavailable=e=>{if(e.data.size){size+=e.data.size;if(size<=60*1024*1024)chunks.push(e.data);else{failure="Ukuran video melampaui batas 60 MB.";if(recorder.state!=="inactive")recorder.stop();}}};
      recorder.onerror=()=>{failure="MediaRecorder gagal merekam layar.";if(recorder.state!=="inactive")recorder.stop();};
      const stream=capture;
      recorder.onstop=()=>{
        if(screenTimer.current)clearTimeout(screenTimer.current);screenTimer.current=null;
        stream.getTracks().forEach(t=>t.stop());screenStream.current=null;screenRecorder.current=null;captureStarting.current=false;setScreenRec(false);
        if(epoch!==captureEpoch.current||safetyLocked.current)return;
        if(!failure&&size>0&&chunks.length){setVideoChat(targetChat);setRecordedVideo(new Blob(chunks,{type:"video/webm"}));setNotice("Rekaman selesai. Preview siap.");void log("success");}
        else {setNotice(failure||"Tidak ada data video yang berhasil direkam.");void log("failed");}
      };
      stream.getVideoTracks()[0].onended=()=>{if(recorder.state!=="inactive")recorder.stop();};
      recorder.start(1000);screenRecorder.current=recorder;setScreenRec(true);setRecordedVideo(null);setNotice(`Merekam layar selama maksimal ${seconds} detik.`);
      screenTimer.current=setTimeout(()=>{if(recorder.state!=="inactive")recorder.stop();},seconds*1000);
    }catch(e){capture?.getTracks().forEach(t=>t.stop());screenStream.current=null;screenRecorder.current=null;captureStarting.current=false;setScreenRec(false);setNotice(e instanceof Error?e.message:"Rekaman gagal. Periksa izin layar.");await log("failed");}
  };
  const recordingControls = () => <>
    {recordRequest&&recordRequest.chatId===chatId&&<article className="message assistant"><span>ABUD · SCREEN RECORDING</span><p>Konfirmasi perekaman layar {recordRequest.seconds} detik (tanpa audio).</p><button onClick={()=>void recordDesktop(recordRequest.seconds,recordRequest.chatId)}>Mulai rekam {recordRequest.seconds} detik</button> <button onClick={()=>{const request=recordRequest;setRecordRequest(null);void run(async()=>{await api!.call("screenRecordingLog",{chatId:request.chatId,kind:"cancel"});await refresh();});}}>Batal</button></article>}
    {videoUrl&&videoChat===chatId&&<article className="message assistant"><span>ABUD · VIDEO PREVIEW</span><video className="chat-image" src={videoUrl} controls/><button onClick={()=>void run(async()=>{if(recordedVideo)await api!.call("saveRecording",new Uint8Array(await recordedVideo.arrayBuffer()));})}>Simpan WebM</button></article>}
  </>;
  const working = !["idle", "error"].includes(state);
  const p = snapshot?.preferences ?? defaults;
  return (
    <div className={"app " + (tab === "home" ? "home-fit " : "") + (p.reducedMotion ? "reduced-motion" : "")}>
      <div className="grid-floor" />
      <header className="topbar">
        <div className="brand">
          <img className="brand-mark" src="./abud-brand.png" alt="ABUD Personal AI Assistant" width={64} height={64} />
          <i />
          <strong>
            ABUD <b>OS</b>
          </strong>
          <span className="version">PERSONAL AI / V1.0 RC34</span>
        </div>
        <div className="top-status">
          {api&&<ModeChip api={api}/>}
          {api&&<button className={"diagnostics-control ghost-control"+(p.ghostMode?" on":"")} aria-pressed={!!p.ghostMode} title={p.ghostMode?"Mode Hantu aktif: ABUD tidak memakai internet. Klik untuk mematikan.":"Mode Hantu: putus dari internet, hanya AI lokal dan jaringan rumah"} onClick={()=>void run(async()=>{await api.call("ghostSet",{on:!p.ghostMode});})}>{p.ghostMode?"HANTU AKTIF":"HANTU"}</button>}
          {api&&<button className="diagnostics-control" title="Mode mini: jendela kecil selalu di atas" onClick={()=>void api.call("miniToggle").catch(()=>{})}>MINI</button>}
          {api&&<button className="emergency-control" disabled={!safetyStatus} onClick={()=>void run(async()=>{const v=await api.call<{locked:boolean;reason:string}>(safetyLocked.current?"emergencyResume":"emergencyStop");applySafety(v);})}>{safetyStatus?.locked?"RESUME":"EMERGENCY STOP"}</button>}
          {api&&<button className="diagnostics-control" onClick={()=>void run(async()=>{setDiagnostics(JSON.stringify(await api.call("diagnostics"),null,2));})}>DIAG</button>}
          <span className={online ? "dot" : "dot off"} />
          {online ? "NETWORK AVAILABLE" : "OFFLINE"}
          <i />
          {clock.toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          })}
          <span className="top-date">
            {clock.toLocaleDateString("id-ID", {
              day: "2-digit",
              month: "short",
            })}
          </span>
        </div>
      </header>
      <aside className="nav">
        <div className="nav-top">
          {[
            [Home, "home", "Command center"],
            [LayoutDashboard, "mission", "Mission Control"],
            [MessageSquare, "chat", "Percakapan"],
            [ActivityIcon, "activity", "Aktivitas"],
            [InboxIcon, "inbox", "Kotak masuk"],
            [FileText, "notes", "Catatan"],
            [PenLine, "studio", "Studio dokumen"],
            [Bot, "agents", "Agent Center"],
            [Command, "secretary", "Secretary"],
            [Radio, "meeting", "Meeting Observer"],
            [Lightbulb, "house", "ABUD Home"],
            [Settings, "settings", "Pengaturan"],
          ].map(([Icon, id, label]) => {
            const I = Icon as typeof Home;
            return (
              <button
                key={id as string}
                data-tip={label as string}
                aria-label={label as string}
                aria-current={tab === id ? "page" : undefined}
                className={tab === id ? "active" : ""}
                onClick={() => setTab(id as string)}
              >
                <I size={21} />
              </button>
            );
          })}
        </div>
        <div className="nav-footer">
          <ShieldCheck size={20} />
          <span>
            LOCAL
            <br />
            CONTROL
          </span>
        </div>
      </aside>
      <main className={tab === "settings" ? "workspace-main" : undefined}>
        <div className="page-heading">
          <div>
            <div className="eyebrow">ABUD INTELLIGENCE SYSTEM</div>
            <h1>
              {tab === "home"
                ? "Command center"
                : tab === "chat"
                  ? "Percakapan"
                  : tab === "activity"
                    ? "Aktivitas sistem"
                    : tab === "notes"
                      ? "Catatan pribadi"
                      : tab === "agents" ? "Agent Center" : tab === "secretary" ? "Personal Secretary" : tab === "meeting" ? "Meeting Observer" : "Interactive Workspace"}
            </h1>
          </div>
          <span className="status-badge">
            <span className={"dot " + (state === "error" ? "off" : "")} />
            {labels[state]}
          </span>
        </div>
        {api && tab !== "meeting" && tab !== "settings" && (
          <div className={"handsfree-bar " + (handsFree ? "enabled" : "")}>
            <div>
              <span className={"dot " + (state === "listening" ? "" : "off")} />
              <strong>
                {handsFree
                  ? state === "listening"
                    ? "Gue dengerin. Langsung ngomong aja."
                    : p.bargeIn && state === "speaking"
                      ? "Gue lagi bicara · interupsi suara aktif"
                      : "Gue lagi merespons · mikrofon dijeda"
                  : "Percakapan hands-free"}
              </strong>
              <small>
                {handsFree
                  ? "Deteksi suara lokal · transkripsi sesuai Settings"
                  : "Mulai ngobrol tanpa tahan tombol. Bisa dihentikan kapan saja."}
              </small>
              {lastHeard&&<small className="last-heard">Ucapan dikenali: {lastHeard.slice(0,200)}</small>}
            </div>
            <button
              disabled={!api || (!handsFree && working)}
              onClick={() =>
                handsFree ? void stop() : void startConversation()
              }
            >
              {handsFree ? <Square size={16} /> : <Mic size={16} />}{" "}
              {handsFree ? "Berhenti dengarkan" : "Mulai ngobrol"}
            </button>
          </div>
        )}
        <SetupPanel api={api} />
        {!api && (
          <div className="notice">
            Buka melalui aplikasi desktop Electron. Browser ini hanya
            menampilkan antarmuka, tanpa akses PC atau provider.
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            {notice}
            <button
              aria-label="Tutup pesan"
              onClick={() => {
                setNotice("");
                setState((s) => (s === "error" ? "idle" : s));
              }}
            >
              ×
            </button>
          </div>
        )}
        {localReport && localReportChatId===chatId && <section className="local-report" aria-label="Hasil perintah lokal"><header><strong>Hasil perintah · Lokal</strong><button type="button" onClick={()=>{visibleReport.current="";setLocalReport("");setContextReply(null);}} aria-label="Tutup hasil lokal">×</button></header><pre>{localReport}</pre>{contextReply&&contextReply.chatId===chatId&&<div className="context-reply" role="status"><span>ABUD · tentang hasil ini</span><p>{contextReply.text}</p></div>}</section>}
        {!localReport&&contextReply&&contextReply.chatId===chatId&&<section className="local-report context-only" aria-label="Jawaban konteks"><header><strong>ABUD · Konteks</strong><button type="button" onClick={()=>setContextReply(null)} aria-label="Tutup jawaban">×</button></header><p className="context-text">{contextReply.text}</p></section>}
        {tab === "home" && (
          <div className="dashboard">
            <div className="left-column">
              <Panel title="SYSTEM STATUS" tag="LIVE">
                <div className="metric">
                  <div
                    className="gauge"
                    style={
                      {
                        "--value": `${metrics?.cpu ?? 0}%`,
                      } as React.CSSProperties
                    }
                  >
                    <span>{metrics ? metrics.cpu + "%" : "—"}</span>
                  </div>
                  <div>
                    <h3>CPU</h3>
                    <p>
                      {metrics
                        ? `${metrics.cores} logical cores`
                        : "Menunggu pengukuran"}
                    </p>
                    <div className="meter">
                      <i style={{ width: (metrics?.cpu ?? 0) + "%" }} />
                    </div>
                  </div>
                  <Cpu className="dim" size={19} />
                </div>
                <div className="metric">
                  <div
                    className="gauge"
                    style={
                      {
                        "--value": `${metrics?.ram ?? 0}%`,
                      } as React.CSSProperties
                    }
                  >
                    <span>{metrics ? metrics.ram + "%" : "—"}</span>
                  </div>
                  <div>
                    <h3>MEMORY</h3>
                    <p>
                      {metrics
                        ? `${metrics.usedGB.toFixed(1)} / ${metrics.totalGB.toFixed(1)} GB`
                        : "Menunggu pengukuran"}
                    </p>
                    <div className="meter">
                      <i style={{ width: (metrics?.ram ?? 0) + "%" }} />
                    </div>
                  </div>
                </div>
                <div className="system-foot">
                  <span>{metrics?.platform ?? "DESKTOP"}</span>
                  <span>REFRESH / 2 SEC</span>
                </div>
              </Panel>
              <Panel title="AI CONNECTIONS">
                <button className="module" onClick={() => setTab("settings")}>
                  <div className="module-icon">
                    <Command size={20} />
                  </div>
                  <div>
                    <h3>OLLAMA LOCAL</h3>
                    <p>
                      {p.ollamaModel || "Model otomatis · tanpa API key"}
                    </p>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <button className="module" onClick={() => setTab("settings")}>
                  <div className="module-icon">
                    <Volume2 size={20} />
                  </div>
                  <div>
                    <h3>WINDOWS VOICE</h3>
                    <p>
                      Suara lokal · tanpa API key
                    </p>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <div className="module subdued">
                  <div className="module-icon">
                    <Radio size={20} />
                  </div>
                  <div>
                    <h3>EXTENSIONS</h3>
                    <p>ABUD Home lewat Home Assistant · Discord belum tersedia</p>
                  </div>
                </div>
              </Panel>
              <div className="small-caption">
                <ShieldCheck size={14} /> Kontrol PC melalui tindakan yang
                diizinkan
              </div>
            </div>
            <div className="center-column">
              <div className="stage">
                <span className="stage-meta">{p.visualMode==="avatar"?"Holographic avatar":"Intelligence core"}{activeProvider?" · "+activeProvider:""}</span>
                <div className="stage-controls" role="group" aria-label="Mode visual">
                  {(["core","avatar"] as const).map(m=><button key={m} type="button" aria-pressed={p.visualMode===m} disabled={!api||working} onClick={()=>void run(async()=>{if(!snapshot)return;await api!.call("saveSettings",{preferences:{...snapshot.preferences,visualMode:m}});await refresh();})}>{m==="core"?"Core":"Avatar"}</button>)}
                </div>
                <Core3D state={state} bins={bins} mode={p.visualMode} quality={p.visualQuality} intensity={p.animationIntensity} reducedMotion={p.reducedMotion} step={taskStep&&taskStep.chatId===chatId?taskStep:lastFinished} signals={{approval:approvalSignal,locked:!!safetyStatus?.locked}} fallback={<Core state={state} reduced={p.reducedMotion} bins={bins} />} />
              </div>
              <div className="greeting">
                <span className="eyebrow">{labels[state].toUpperCase()}</span>
                <h2>Ada yang bisa gue bantu?</h2>
                <p>
                  {greeting || "Ide, obrolan, atau urusan PC. Tinggal bilang."}
                </p>
              </div>
              <div className="suggestions">
                {[
                  "Jam berapa sekarang?",
                  "Cek status PC",
                  "Buka kalkulator",
                ].map((t) => (
                  <button
                    key={t}
                    disabled={working || !api}
                    onClick={() => void send(t)}
                  >
                    {t}
                    <ArrowUpRight size={12} />
                  </button>
                ))}
              </div>
            </div>
            <div className="right-column">
              <Panel title="CONVERSATION" className="conversation-panel">
                <div className="conversation-tabs"><button onClick={()=>setTranscriptOnly(false)} aria-pressed={!transcriptOnly}>Chat</button><button onClick={()=>setTranscriptOnly(true)} aria-pressed={transcriptOnly}>Voice transcript</button><button onClick={()=>setTab("chat")}>Expand</button></div>
                <section className="home-conversation" aria-label="Percakapan di halaman awal">
                  {taskStep&&taskStep.chatId===chatId&&<p className="agent-progress" role="status">Langkah {taskStep.count}/{taskStep.max} · {taskStep.label} · {taskStep.status==="running"?"berjalan":taskStep.status==="success"?"hasil diterima":taskStep.status==="unverified"?"belum terverifikasi":"gagal/ditolak"}</p>}
                  {convo?.messages.filter(m=>!transcriptOnly||m.role==="assistant"||m.inputMode==="voice").map(m=><article className={"message "+m.role} key={m.id}><span>{m.role==="user"?"YOU":"ABUD"}{m.inputMode==="voice"?" · VOICE":""}</span><p>{m.content}</p>{m.screenshot&&<button className="screenshot-thumb" type="button" title="Buka preview screenshot" onClick={()=>setImagePreview({src:m.screenshot!,chatId:convo!.id,messageId:m.id})}><img className="chat-image" src={m.screenshot} alt="Screenshot desktop — klik untuk preview"/></button>}</article>)}
                  {stream&&<article className="message assistant"><span>ABUD · MENJAWAB</span><p>{stream}</p></article>}
                  {transcriptOnly&&lastHeard&&state==="transcribing"&&<p>{lastHeard}</p>}
                  {!convo?.messages.length&&!stream&&<p>Mulai ngobrol dengan ABUD.</p>}
                  {recordingControls()}
                  {tab==="home"&&<div ref={chatEnd}/>}
                </section>
              </Panel>
              <Panel title="VOICE STATUS"><div className="voice-foot"><span>{VOICE_STATE_LABEL[voiceState]}</span><span>{handsFree?"HANDS-FREE":"PTT"}</span></div>{bargeMs.count>0&&<div className="voice-foot" title="Dari awal ucapan terdeteksi sampai suara ABUD dihentikan (sisi aplikasi, belum termasuk latensi speaker)."><span>Barge-in p50 {bargeMs.p50} ms · p95 {bargeMs.p95} ms</span><span>{bargeMs.count}×</span></div>}</Panel>
              <Panel title="QUICK ACCESS" className="quick-panel">
                <button disabled={!api||(working&&!handsFree)||screenRec||!!safetyStatus?.locked} onClick={()=>{if(!api)return;void (async()=>{await stop();setNotice("Memeriksa AI lokal. Jika perlu instalasi atau download, ABUD akan meminta izin.");setNotice(await api.call<string>("modelSetup"));})().catch(e=>setNotice(e instanceof Error?e.message:"Setup AI gagal."));}}>Siapkan AI lokal</button>
                <button disabled={!api||working||screenRec} onClick={()=>void captureDesktop()}>Screenshot desktop</button>
                <button disabled={!api||(!screenRec&&(working||!!recordRequest))} onClick={()=>void recordDesktop()}>{screenRec?"● STOP RECORDING":"Record screen (max 2 min)"}</button>
                <button onClick={() => setTab("notes")}>
                  <FileText size={17} /> Catatan lokal{" "}
                  <ChevronRight size={14} />
                </button>
                <button onClick={() => setTab("settings")}>
                  <Folder size={17} /> Folder yang diizinkan{" "}
                  <ChevronRight size={14} />
                </button>
              </Panel>
            </div>
          </div>
        )}
        {tab === "agents" && <AgentCenter api={api} steps={stepLog} chatId={chatId} activity={snapshot?.activity ?? []} state={state} provider={activeProvider} />}
        {tab === "secretary" && api && <SecretaryPanel api={api}/>}
        {tab === "house" && api && <HomePanel api={api} busy={!!safetyStatus?.locked}/>}
        {tab === "inbox" && api && <InboxPanel api={api}/>}
        {tab === "mission" && api && <MissionPanel api={api} onOpen={setTab}/>}
        {tab === "studio" && api && <StudioPanel api={api}/>}
        {api && <ReauthPrompt api={api} />}
        {api && <MacSetup api={api} />}
        {api && <ApprovalBar api={api} />}
        {tab === "meeting" && api && <MeetingPanel api={api} busy={working||handsFree||screenRec||!!safetyStatus?.locked} voiceStart={meetingVoiceStart} onVoiceStartConsumed={()=>setMeetingVoiceStart(false)}/>}
        {tab === "chat" && (
          <div className="chat-layout">
            <section className="chat-sidebar">
              <button
                className="primary"
                disabled={working || !api}
                onClick={() => void run(newChat)}
              >
                <Plus size={16} /> Percakapan baru
              </button>
              {snapshot?.conversations.map((c) => (
                <div
                  className={"chat-item " + (chatId === c.id ? "selected" : "")}
                  key={c.id}
                >
                  <button
                    disabled={working}
                    onClick={() => {
                      setChatId(c.id);
                      setStream("");
                    }}
                  >
                    {c.title}
                  </button>
                  <button
                    aria-label="Hapus percakapan"
                    disabled={working}
                    onClick={() =>
                      void run(async () => {
                        await api!.call("deleteChat", c.id);
                        if (chatId === c.id) setChatId("");
                        await refresh();
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </section>
            <section className="chat-content">
              <div className="chat-toolbar">
                <span>{convo?.title ?? "Mulai percakapan dengan ABUD"}</span>
                {convo && (
                  <button
                    onClick={() =>
                      void run(async () =>
                        setNotice(
                          await api!.call<string>("exportChat", convo.id),
                        ),
                      )
                    }
                  >
                    <Download size={15} /> Ekspor
                  </button>
                )}
                {convo && handoffTargets.length > 0 && (
                  <span className="handoff-control">
                    <select aria-label="Pilih HP" value={handoffTarget} onChange={(e) => setHandoffTarget(e.target.value)}>
                      {handoffTargets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <button onClick={() => void run(async () => setNotice(await api!.call<string>("handoffToPhone", { chatId: convo.id, deviceId: handoffTarget || handoffTargets[0].id })))}>Lanjutkan di HP</button>
                  </span>
                )}
              </div>
              <div className="messages">
                {taskStep&&taskStep.chatId===chatId&&<p className="agent-progress" role="status">Langkah {taskStep.count}/{taskStep.max} · {taskStep.label} · {taskStep.status==="running"?"berjalan":taskStep.status==="success"?"hasil diterima":taskStep.status==="unverified"?"belum terverifikasi":"gagal/ditolak"}</p>}
                {!convo?.messages.length && !stream && (
                  <div className="chat-empty">
                    <img className="brand-mark chat-brand-mark" src="./abud-brand.png" alt="ABUD Personal AI Assistant" width={140} height={140} />
                    <h2>Halo. Gue ABUD.</h2>
                    <p>
                      Ketik pesan atau tahan mikrofon untuk mulai.
                      <br />
                      Siapkan Ollama dan suara lokal untuk menggunakan ABUD tanpa API key.
                    </p>
                  </div>
                )}
                {convo?.messages.map((m) => (
                  <article className={"message " + m.role} key={m.id}>
                    <span className="message-label">
                      {m.role === "user" ? "YOU" : "ABUD"}
                      {m.interrupted ? " · TERHENTI" : ""}
                    </span>
                    <p>{m.content}</p>
                    {m.screenshot&&<button className="screenshot-thumb" type="button" title="Buka preview screenshot" onClick={()=>setImagePreview({src:m.screenshot!,chatId:convo!.id,messageId:m.id})}><img className="chat-image" src={m.screenshot} alt="Screenshot desktop — klik untuk preview"/></button>}
                  </article>
                ))}
                {stream && (
                  <article className="message assistant">
                    <span className="message-label">ABUD · MENJAWAB</span>
                    <p>
                      {stream}
                      <span className="cursor" />
                    </p>
                  </article>
                )}
                {recordingControls()}
                <div ref={chatEnd} />
              </div>
            </section>
          </div>
        )}
        {tab === "activity" && (
          <Panel
            title="RIWAYAT TINDAKAN"
            tag={`${snapshot?.activity.length ?? 0} EVENTS`}
          >
            <div className="activity-list">
              {snapshot?.activity.length ? (
                snapshot.activity.map((a) => (
                  <div className="full-activity" key={a.id}>
                    <ActivityIcon size={18} />
                    <div>
                      <h3>{a.label}</h3>
                      <p>{a.detail}</p>
                    </div>
                    <span className={"pill " + a.status}>{a.status}</span>
                    <time>{new Date(a.at).toLocaleString("id-ID")}</time>
                  </div>
                ))
              ) : (
                <div className="empty">
                  Belum ada aktivitas. Tidak ada data simulasi.
                </div>
              )}
            </div>
          </Panel>
        )}
        {tab === "notes" && (
          <div className="notes-layout">
            <Panel title="CATATAN BARU">
              <form
                className="note-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await api!.call("saveNote", {
                      title: noteTitle,
                      body: noteBody,
                    });
                    setNoteTitle("");
                    setNoteBody("");
                    await refresh();
                  });
                }}
              >
                <label>
                  Judul
                  <input
                    required
                    maxLength={120}
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />
                </label>
                <label>
                  Isi catatan
                  <textarea
                    required
                    maxLength={12000}
                    rows={10}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                  />
                </label>
                <button className="primary" disabled={!api}>
                  <Plus size={16} /> Simpan catatan
                </button>
              </form>
            </Panel>
            <section>
              <input
                placeholder="Cari catatan…"
                aria-label="Cari catatan"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="note-grid">
                {snapshot?.notes
                  .filter((n) =>
                    (n.title + " " + n.body)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((n) => (
                    <article className="note" key={n.id}>
                      <h3>{n.title}</h3>
                      <p>{n.body}</p>
                      <footer>
                        <time>
                          {new Date(n.at).toLocaleDateString("id-ID")}
                        </time>
                        <button
                          aria-label="Hapus catatan"
                          onClick={() =>
                            void run(async () => {
                              await api!.call("deleteNote", n.id);
                              await refresh();
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </footer>
                    </article>
                  ))}
              </div>
            </section>
          </div>
        )}
        {tab === "settings" && snapshot && (
          <SettingsPanel
            onPhoneMode={(enabled) => {
              phoneMode.current = enabled;
              if(enabled){visibleReport.current="";setLocalReport("");}
            }}
            snapshot={snapshot}
            onRefresh={refresh}
            onNotice={setNotice}
            testVoice={() =>
              run(async () => {
                if (busy.current) throw Error("Hentikan proses dahulu");
                busy.current = true;
                const token = ++generation.current;
                try {
                  await speak(
                    "Halo, gue ABUD. Suara ini menggunakan model pilihan lo.",
                    token,
                    { ...p, muted: false },
                  );
                  setNotice("Tes suara selesai.");
                } finally {
                  busy.current = false;
                  setState("idle");
                }
              })
            }
            busy={working}
          />
        )}
      </main>
      {(tab === "home" || tab === "chat") && (
        <div className="composer-area">
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <span className="prompt-symbol">›</span>
            <input
              aria-label="Perintah untuk ABUD"
              placeholder="Ketik perintah untuk ABUD…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={12000}
              disabled={!api||dictating}
            />
            <button
              type="button"
              className={"mic-button "+(dictating&&state==="listening"?"recording":"")}
              aria-label={dictating?"Selesaikan dikte lokal":"Dikte lokal ke draft"}
              title="Dikte offline ke draft; klik untuk mulai atau selesai. Tidak mengirim otomatis."
              disabled={!api||screenRec||safetyStatus?.locked||(working&&!handsFree&&!(dictating&&state==="listening"))}
              onClick={()=>void mic("dictate")}
            ><FileText size={20}/></button>
            <button
              type="button"
              className={
                "mic-button " + (state === "listening" ? "recording" : "")
              }
              aria-label="Tahan untuk bicara"
              title="Tahan untuk bicara; hotkey untuk mulai/berhenti"
              disabled={!api||dictating}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                hold.current = true;
                void mic("hold");
              }}
              onPointerUp={() => {
                hold.current = false;
                engine.current!.finishRecording();
              }}
              onPointerCancel={() => {
                hold.current = false;
                void stop();
              }}
              onKeyDown={(e) => {
                if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                  e.preventDefault();
                  hold.current = true;
                  void mic("hold");
                }
              }}
              onKeyUp={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  hold.current = false;
                  engine.current!.finishRecording();
                }
              }}
            >
              <Mic size={22} />
            </button>
            <i />
            {working ? (
              <button
                type="button"
                aria-label="Hentikan respons"
                onClick={() => void stop()}
              >
                <Square size={20} />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Kirim pesan"
                disabled={!api || !text.trim()}
              >
                <Send size={22} />
              </button>
            )}
          </form>
          <div className="composer-caption">
            <span>
              <span className="dot" />{" "}
              {activeProvider ? `AI · ${activeProvider.toUpperCase()} (TERAKHIR)` : "AI · OLLAMA LOCAL / NO API BILLING"}
            </span>
            <span>
              {liveCaption?"“"+liveCaption+"”":dictating?"DIKTE LOKAL · TIDAK MENGIRIM OTOMATIS":handsFree
                ? "JEDA BICARA UNTUK MENGIRIM · STOP UNTUK BERHENTI"
                : "TAHAN MIC UNTUK BICARA · MAKS. 60 DETIK"}
            </span>
          </div>
        </div>
      )}
      {working && tab !== "home" && tab !== "chat" && (
        <button className="floating-stop" onClick={() => void stop()}>
          <Square size={16} /> Stop
        </button>
      )}
      {screenRec && <button className="recording-stop" onClick={()=>void recordDesktop()}>● STOP SCREEN RECORDING</button>}
      {imagePreview&&<ScreenshotViewer key={imagePreview.messageId} src={imagePreview.src} onClose={()=>setImagePreview(null)} onSave={()=>api!.call<boolean>("saveScreenshot",{chatId:imagePreview.chatId,messageId:imagePreview.messageId})}/>}
      {incoming&&<div className="handoff-banner" role="alert"><span>{incoming.device} meneruskan percakapan: <b dir="auto">{incoming.title||"percakapan"}</b></span><button onClick={()=>{setTab("chat");setChatId(incoming.chatId);setStream("");setIncoming(null);}}>Buka di PC</button><button className="link" onClick={()=>setIncoming(null)}>Nanti</button></div>}
      {diagnostics&&<div className="diagnostics-overlay" role="dialog" aria-label="ABUD diagnostics"><section><h2>System Diagnostics</h2><pre>{diagnostics}</pre><button onClick={()=>setDiagnostics("")}>Tutup</button> <button onClick={()=>void navigator.clipboard.writeText(diagnostics).catch(e=>setNotice(String(e)))}>Copy</button></section></div>}
      <footer className="app-footer">
        <span>
          <b>///</b> ABUD OS <i /> PRIVATE WORKSPACE
        </span>
        <span>AI BERBASIS INTERNET · KONTROL LOKAL</span>
      </footer>
    </div>
  );
}
function SettingsPanel({
  onPhoneMode,
  snapshot,
  onRefresh,
  onNotice,
  testVoice,
  busy,
}: {
  onPhoneMode: (enabled: boolean) => void;
  snapshot: Snapshot;
  onRefresh: () => Promise<Snapshot | undefined>;
  onNotice: (s: string) => void;
  testVoice: () => unknown;
  busy: boolean;
}) {
  const [displays, setDisplays] = useState<
    { id: string; label: string; width: number; height: number }[]
  >([]);
  const [targets, setTargets] = useState<
    { handle: string; title: string; app: string }[]
  >([]);
  const [target, setTarget] = useState("");
  useEffect(() => {
    void api!
      .call<typeof displays>("displays")
      .then(setDisplays)
      .catch(() => {});
    void api!
      .call<{ handle: string } | null>("typingTarget")
      .then((t) => setTarget(t?.handle ?? ""))
      .catch(() => {});
  }, []);
  const [phone, setPhone] = useState<PhoneStatus | null>(null);
  const [pairing, setPairing] = useState(false);
  useEffect(() => {
    void api!
      .call<PhoneStatus>("phoneStatus")
      .then((s) => {
        setPhone(s);
        onPhoneMode(s.enabled);
      })
      .catch((e) => onNotice(e.message));
  }, []);
  const [p, setP] = useState(snapshot.preferences);
  const [category, setCategory] = useState("overview");
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [fishKey,setFishKey]=useState("");
  const [groqKey,setGroqKey]=useState("");
  const [routerKey,setRouterKey]=useState("");
  const [serverKey,setServerKey]=useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const field = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setP((s) => ({ ...s, [key]: value }));
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Gagal");
    }
  };
  const dirty = JSON.stringify(p) !== JSON.stringify(snapshot.preferences) || !!fishKey || !!groqKey || !!routerKey || !!serverKey;
  const save = async () => {
    if (saveLock.current) throw Error("Pengaturan sedang disimpan.");
    saveLock.current = true;
    setSaving(true);
    try {
      await api!.call("saveSettings", { preferences: p, fishKey:fishKey||undefined,groqKey:groqKey||undefined,routerKey:routerKey||undefined,abudServerKey:serverKey||undefined });
      setFishKey("");setGroqKey("");setRouterKey("");setServerKey("");
      const s = await onRefresh();
      if(s)setP(s.preferences);
      onNotice(s?.hotkeyError || "Pengaturan disimpan.");
    } finally { saveLock.current = false; setSaving(false); }
  };
  const categories = [
    {id:"overview",label:"Overview",icon:LayoutDashboard,description:"Status izin, resource PC, dan akses cepat."},
    {id:"ai",label:"AI & Model",icon:Cpu,description:"Groq Free, model Ollama opsional, dan konfigurasi memori AI."},
    {id:"permissions",label:"Tools & Izin",icon:ShieldCheck,description:"Kontrol desktop, layar, browser, dan akses folder."},
    {id:"voice",label:"Suara & Audio",icon:Mic,description:"Profil Drama 3, STT, mikrofon, dan hands-free."},
    {id:"skills",label:"Skills & Runtime",icon:Layers,description:"Skill library, Office, dan aplikasi pendukung."},
    {id:"integrations",label:"Integrations",icon:Globe,description:"OAuth Google Workspace dan layanan Google yang diizinkan."},
    {id:"mobile",label:"Mobile",icon:Wifi,description:"Pairing perangkat dan transfer file lokal."},
    {id:"personal",label:"Personalisasi",icon:SlidersHorizontal,description:"Preferensi percakapan dan quiet hours."},
    {id:"appearance",label:"Tampilan",icon:Palette,description:"Mode visual 3D, kualitas grafis, intensitas animasi, dan reduced motion."},
    {id:"data",label:"Data Lokal",icon:Lock,description:"Pengelolaan riwayat, API key, dan reset pengaturan."},
    {id:"finaltest",label:"Uji Akhir",icon:ClipboardCheck,description:"Daftar uji akhir langkah demi langkah dan Laporan Masalah."},
  ];
  const activeCategory = categories.find(c=>c.id===category) ?? categories[0];
  const permissions = [
    {key:"enableTools",label:"Tools",description:"Akses tool PC sesuai izin dan konfirmasi.",icon:Command},
    {key:"computerUse",label:"Computer Use",description:"Buka aplikasi, fokus dan kontrol PC.",icon:Monitor},
    {key:"webEnabled",label:"Web Intelligence",description:"Pencarian web dan riset sumber publik.",icon:Globe},
    {key:"enableScreen",label:"Screen",description:"Izinkan pembacaan layar sesuai permintaan.",icon:ActivityIcon},
  ] as const;
  return (
    <div className="settings">
      <div className="settings-intro workspace-toolbar">
        <div className="workspace-emblem"><ShieldCheck size={23}/></div>
        <div className="workspace-title">
          <h3>Ruang kendali ABUD</h3>
          <p>Kelola kemampuan, provider, dan resource PC dalam satu workspace.</p>
        </div>
        <div className="workspace-save">
          <span role="status" className={dirty?"pending":"saved"}>{saving?"Menyimpan…":dirty?"Perubahan belum disimpan":"Pengaturan tersimpan"}</span>
          <button className="primary" disabled={busy || saving || !dirty} onClick={() => void run(save)}><Check size={16}/> Simpan pengaturan</button>
        </div>
      </div>
      <nav className="workspace-tabs" aria-label="Kategori pengaturan">
        {categories.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={category===id} className={category===id?"selected":""} onClick={()=>setCategory(id)}><Icon size={17}/>{label}</button>)}
      </nav>
      <div className="workspace-section-heading"><h2>{activeCategory.label}</h2><p>{activeCategory.description}</p></div>
      {!snapshot.secureStorage && (
        <div className="notice">
          Penyimpanan rahasia OS tidak tersedia. Penyimpanan API key diblokir.
        </div>
      )}
      {snapshot.hotkeyError && (
        <div className="notice">{snapshot.hotkeyError}</div>
      )}
      {category==="integrations" && api && <GoogleWorkspacePanel api={api}/>}
      {category==="finaltest" && api && <FinalTestPanel api={api} onNotice={onNotice}/>}
      {category==="ai" && api && <OfflineAiPanel api={api} onNotice={onNotice}/>}
      <fieldset className="workspace-form" disabled={saving}>
      <div className="settings-grid workspace-overview" hidden={category!=="overview"}>
        <Panel title="Izin utama" tag="CONTROL">
          <div className="fields workspace-permissions">
            <p className="help">Aktifkan sesuai kebutuhan, lalu klik Simpan pengaturan. Status aktif berasal dari pengaturan tersimpan.</p>
            {permissions.map(({key,label,description,icon:Icon})=><label className="workspace-permission" key={key}>
              <span className="workspace-permission-icon"><Icon size={19}/></span>
              <span className="workspace-permission-copy"><strong>{label}</strong><small>{description}</small><small className={snapshot.preferences[key]?"enabled":"disabled"}>Tersimpan: {snapshot.preferences[key]?"ON":"OFF"}{p[key]!==snapshot.preferences[key]?" · belum disimpan":""}</small></span>
              <input className="workspace-switch" type="checkbox" role="switch" aria-label={label} checked={p[key]} onChange={e=>field(key,e.target.checked)}/>
            </label>)}
          </div>
        </Panel>
        <Panel title="AI Provider" tag="CONFIG">
          <div className="fields workspace-provider">
            <div className="workspace-provider-row"><Cpu size={21}/><div><strong>9Router (utama)</strong><p>{snapshot.preferences.routerEnabled?"Aktif":"Nonaktif"} · {snapshot.preferences.routerModel||"combo belum diisi"} · {snapshot.hasRouterKey?"Key tersimpan":"Key belum tersedia"}</p></div></div>
            <div className="workspace-provider-row"><Cpu size={21}/><div><strong>Groq Free Chat</strong><p>{snapshot.preferences.groqFreeChat?"Diizinkan":"Nonaktif"} · {snapshot.hasGroqKey?"Key tersimpan":"Key belum tersedia"}</p></div></div>
            <div className="workspace-provider-row"><Layers size={21}/><div><strong>Ollama lokal</strong><p>Opsional untuk chat; diperlukan untuk fitur AI lokal tertentu. Status koneksi belum diperiksa di sini.</p></div></div>
            <div className="workspace-provider-row"><ShieldCheck size={21}/><div><strong>Routing readiness</strong><p>{snapshot.preferences.groqFreeChat&&snapshot.preferences.groqSemanticIntent&&snapshot.hasGroqKey&&snapshot.preferences.enableTools?"Semantic: siap konfigurasi":"Semantic: periksa izin Groq, key dan Tools"} · {snapshot.preferences.groqPublicResearch&&snapshot.preferences.webEnabled?"Riset publik diizinkan":"Riset publik belum diizinkan"}</p><small>Konfigurasi saja, bukan tes koneksi. Ketik /uat diagnose di chat untuk rincian.</small></div></div>
            <button onClick={()=>setCategory("ai")}>Kelola provider <ChevronRight size={16}/></button>
            <button onClick={()=>setCategory("voice")}>Kelola suara & API key <ChevronRight size={16}/></button>
          </div>
        </Panel>
      </div>
      <SkillsPanel
        category={category}
        api={api!}
        p={p}
        setP={setP}
        save={save}
        onNotice={onNotice}
      />
      {category==="skills"&&<FileSearchPanel api={api!}/>}
      <div className="settings-grid workspace-settings-grid" hidden={category==="overview"||category==="skills"}>
        <div className="workspace-group" hidden={category!=="ai"}><Panel title="INTELLIGENCE / NO API BILLING"><div className="fields">
        <p className="help">Ollama tetap tersedia tanpa API. Groq chat opsional untuk percakapan biasa; file, layar, background dan auto-recall lintas sesi tetap lokal. Jan proxy, Tavily dan Meetily Pro tetap dinonaktifkan.</p>
        <label className="checkbox"><input type="checkbox" checked={p.groqFreeChat} onChange={e=>field("groqFreeChat",e.target.checked)}/> Groq Chat cepat (Free tier)</label>
        <p className="help">GPT-OSS 20B · kuota dipantau dari respons · gunakan Groq API key lama di Voice / Original & Free. Konfirmasi akun Free tier tanpa pembayaran. Auto-recall lintas sesi hanya untuk chat lokal; semantic routing tetap tersedia dengan izin terpisah.</p>
        <label className="checkbox"><input type="checkbox" checked={p.localFallback} onChange={e=>field("localFallback",e.target.checked)}/> Izinkan fallback chat ke Ollama lokal</label>
        <label className="checkbox"><input type="checkbox" checked={p.cloudAgent!==false} onChange={e=>field("cloudAgent",e.target.checked)}/> Agen cloud: 9Router/Groq menjalankan tool ABUD saat tidak ada AI lokal</label>
        <p className="help">Untuk Mac tanpa Ollama. Permintaan seperti "bukain Spotify" atau "ingetin jam 7" langsung dijalankan oleh model cloud lewat tool ABUD (izin dan konfirmasi tetap sama), bukan dijawab "ucapkan perintah ini". Hanya tool yang relevan dikirim; hasil tool dipotong dan disaring dari kredensial. Layar langsung dan memori lintas sesi tidak pernah dikirim.</p>
        <label className="checkbox"><input type="checkbox" checked={!!p.ghostMode} onChange={e=>field("ghostMode",e.target.checked)}/> Mode Hantu: ABUD tidak memakai internet sama sekali</label>
        <p className="help">Chat cloud, pencarian web, cuaca dan membuka link dimatikan; hanya AI lokal (Ollama) dan perangkat di jaringan rumah. Bisa juga lewat tombol HANTU di atas atau chat "mode hantu". Program lain seperti Ollama sendiri tidak ikut diblokir.</p>
        <label>Guardian: AI boleh bertindak tanpa bertanya sampai<select value={String(p.guardianLevel??3)} onChange={e=>field("guardianLevel",Number(e.target.value) as Preferences["guardianLevel"])}><option value="0">Level 0 · baca saja</option><option value="1">Level 1 · buat catatan/timer/dokumen lokal</option><option value="2">Level 2 · buka aplikasi, file, web</option><option value="3">Level 3 · ketik/klik di aplikasi lain, jadwal (konfirmasi bawaan tetap)</option></select></label>
        <p className="help">Di atas level ini ABUD meminta izin dulu untuk setiap tindakan AI. Level 4 (kirim, hapus, bayar) selalu bertanya. Semua tindakan tercatat di Black Box berantai hash: ketik "black box". Coba tanpa menjalankan apa pun: "simulasikan: &lt;permintaan&gt;".</p>
        <GuardianLogPanel api={api!}/>
        <p className="help">Matikan jika ingin memakai Groq dan tool langsung tanpa mencoba Ollama saat chat gagal. Tindakan privat yang khusus lokal tetap membutuhkan runtime lokal.</p>
        <label className="checkbox"><input type="checkbox" checked={p.selfCheck} onChange={e=>field("selfCheck",e.target.checked)}/> Koreksi diri: periksa jawaban sebelum disimpan</label>
        <p className="help">Cek lokal tanpa biaya: hitungan "a x b = c", klaim sudah melakukan tindakan padahal tidak ada tindakan, tautan yang tidak berasal dari sumber, dan bahasa jawaban. Temuan ditambahkan sebagai catatan, jawaban asli tidak diubah diam-diam.</p>
        <label className="checkbox"><input type="checkbox" checked={p.groqSemanticIntent} onChange={e=>field("groqSemanticIntent",e.target.checked)}/> Groq Free — pahami maksud perintah</label>
        <p className="help">Opsional: kirim ucapan/teks saat ini yang belum dikenali ke Groq untuk memilih tindakan rutin terdaftar. Tidak mengirim riwayat, file, layar atau clipboard. Auto-recall tidak memblokir routing ini. Hindari informasi privat. Memakai kuota Groq Free; tidak ada top-up otomatis.</p>
        <label className="checkbox"><input type="checkbox" checked={p.groqPublicResearch} onChange={e=>field("groqPublicResearch",e.target.checked)}/> Groq Free — analisis artikel publik</label>
        <p className="help">Opsional: saat Groq Free Chat dan Web aktif, izinkan topik riset publik serta cuplikan artikel publik dikirim ke Groq. Tidak mengirim riwayat chat, file, layar, memori atau clipboard. Gunakan akun Free tier tanpa pembayaran; tidak ada top-up atau upgrade otomatis.</p>
        <label className="checkbox"><input type="checkbox" checked={p.webEnabled} onChange={e=>field("webEnabled",e.target.checked)}/> Web Intelligence (cuaca online dan riset sumber publik)</label>
        <label className="checkbox"><input type="checkbox" checked={p.autoRecallLocal} onChange={e=>field("autoRecallLocal",e.target.checked)}/> Ingat konteks sesi lain otomatis (desktop)</label>
        <label className="checkbox"><input type="checkbox" checked={p.workingMemory} onChange={e=>field("workingMemory",e.target.checked)}/> Profil memori otomatis (nama, bahasa, minat, fakta yang lo sebut)</label>
        <label className="checkbox"><input type="checkbox" checked={p.crossChatRecall} onChange={e=>field("crossChatRecall",e.target.checked)}/> Ingat percakapan lain yang relevan (tanpa Ollama; hanya giliran yang sudah pernah ke AI cloud)</label>
        <label>Model embedding Ollama lokal (opsional)<input value={p.memoryEmbeddingModel} placeholder="bge-m3" onChange={e=>field("memoryEmbeddingModel",e.target.value)}/></label>
        <p className="help">Jika model embedding tidak terverifikasi, gunakan pencarian kata kunci lokal.</p>
        <label className="checkbox"><input type="checkbox" checked={p.computerUse} onChange={e=>field("computerUse",e.target.checked)}/> Computer Use (klik/fokus memerlukan konfirmasi)</label>
        <label className="checkbox"><input type="checkbox" checked={p.routerEnabled} onChange={e=>field("routerEnabled",e.target.checked)}/> 9Router — AI utama untuk chat</label>
        <p className="help">Pakai combo 9Router milikmu (misalnya round robin beberapa model free tier) sebelum Groq. Kalau 9Router error, kena limit, atau tidak bisa dihubungi, ABUD pindah ke Groq jika Groq Free Chat aktif. Provider yang sedang dipakai tampil di layar utama.</p>
        <label>URL 9Router<input value={p.routerBaseUrl} placeholder="http://127.0.0.1:20128/v1" onChange={e=>field("routerBaseUrl",e.target.value)}/></label>
        <p className="help">127.0.0.1 hanya berlaku di komputer yang menjalankan 9Router. Dari laptop lain di jaringan rumah, pakai IP komputer itu, misalnya http://192.168.1.10:20128/v1. Alamat internet wajib https.</p>
        <label>Nama combo / model<input value={p.routerModel} placeholder="Abud-Combo" onChange={e=>field("routerModel",e.target.value)}/></label>
        <label>9Router API key<input type="password" autoComplete="off" value={routerKey} onChange={e=>setRouterKey(e.target.value)} placeholder={snapshot.hasRouterKey?"Key lama tersimpan":"Tempel API key dari dashboard 9Router"}/></label>
        <p className="help">Key disimpan terenkripsi di perangkat ini dan hanya dikirim ke URL 9Router di atas. Jangan tempel key di chat.</p>
        <label className="checkbox"><input type="checkbox" checked={p.abudServerEnabled} onChange={e=>field("abudServerEnabled",e.target.checked)}/> ABUD Server (opsional) — memori vektor pgvector, cache Redis, model lokal vLLM</label>
        <p className="help">Server Python milikmu sendiri (folder server/ di repo ABUD), dijalankan di PC lewat Docker/WSL2 atau di VPS. Kalau aktif, ingatan lintas percakapan memakai embedding dari server. Kalau server mati, ABUD otomatis kembali ke pencarian kata kunci. Untuk memakai model lokal server sebagai otak chat, isi URL 9Router dengan alamat server + /v1 dan model abud-local.</p>
        <label>URL ABUD Server<input value={p.abudServerUrl} placeholder="http://127.0.0.1:8765" onChange={e=>field("abudServerUrl",e.target.value)}/></label>
        <label>Token ABUD Server<input type="password" autoComplete="off" value={serverKey} onChange={e=>setServerKey(e.target.value)} placeholder={snapshot.hasAbudServerKey?"Token lama tersimpan":"Hasil perintah: abud-server --print-token"}/></label>
        <label>Batas panggilan Groq per hari (0 = tanpa batas)<input type="number" min={0} max={100000} step={10} value={p.cloudDailyLimit} onChange={e=>field("cloudDailyLimit",Math.max(0,Math.min(100000,Math.round(Number(e.target.value)||0))))}/></label>
        <p className="help">Kalau batas tercapai, percakapan hari itu memakai model lokal saja (jika ada). Tetap gratis; batas ini membantu menjaga kuota Free tier.</p>
        <UsagePanel api={api!}/>
        </div></Panel></div>
        <div className="workspace-group" hidden={category!=="voice"}><Panel title="VOICE / ORIGINAL & FREE"><div className="fields">
        {api&&<VoiceStatusPanel api={api} saved={snapshot.preferences.fishVoiceProfile+String(snapshot.preferences.fishFreeVoice)}/>}
        <label className="checkbox"><input type="checkbox" checked={p.fishFreeVoice} onChange={e=>field("fishFreeVoice",e.target.checked)}/> Fish Audio</label>
        <label>Profil suara<select value={p.fishVoiceProfile==="original"?"original":"free"} onChange={e=>field("fishVoiceProfile",e.target.value as Preferences["fishVoiceProfile"])}><option value="original">Original · Drama 3 (kredit akun)</option><option value="free">Free · S2.1 Pro Free</option></select></label>
        <p className="help">Voice ID lama tetap digunakan. Original memakai kredit akun; matikan auto-recharge di Fish Audio. ABUD tidak melakukan top-up atau mengganti engine otomatis saat gagal.</p>
        <label>Voice ID Fish Audio<input value={p.voiceId} onChange={e=>field("voiceId",e.target.value)} placeholder="Voice ID pilihan lama"/></label>
        <label>Fish API key<input type="password" autoComplete="off" value={fishKey} onChange={e=>setFishKey(e.target.value)} placeholder={snapshot.hasFishKey?"Key lama tersimpan":"Masukkan API key Fish"}/></label>
        <label className="checkbox"><input type="checkbox" checked={p.groqFreeStt} onChange={e=>field("groqFreeStt",e.target.checked)}/> Groq Whisper (akun Free tier)</label>
        <label className="checkbox"><input type="checkbox" checked={p.liveTranscript} onChange={e=>field("liveTranscript",e.target.checked)}/> Subtitle langsung saat bicara (Groq Whisper, maks 12 permintaan/menit)</label>
        <label className="checkbox"><input type="checkbox" checked={p.ownerVoiceOnly} onChange={e=>field("ownerVoiceOnly",e.target.checked)}/> Hands-free: hanya dengar suara saya (rekam suara dulu di Pengaturan → Data)</label>
        <label>Groq API key<input type="password" autoComplete="off" value={groqKey} onChange={e=>setGroqKey(e.target.value)} placeholder={snapshot.hasGroqKey?"Key lama tersimpan":"Masukkan key Free tier"}/></label>
        <label>Model Whisper<select value={p.sttModel} onChange={e=>field("sttModel",e.target.value as Preferences["sttModel"])}><option value="whisper-large-v3">Whisper Large V3</option><option value="whisper-large-v3-turbo">Whisper Large V3 Turbo</option></select></label>
        <p className="help">Jika Groq gagal atau kuota habis, coba Faster Whisper lokal. ABUD tidak bisa mengecek tier akun Groq; jangan gunakan key akun berbayar. Nonaktifkan Fish untuk suara Windows offline.</p>
        <label>Bahasa ucapan<select value={p.sttLanguage} onChange={e=>field("sttLanguage",e.target.value as Preferences["sttLanguage"])}><option value="auto">Otomatis / multibahasa</option><option value="id">Indonesia</option><option value="en">English</option><option value="ar">العربية</option></select></label>
        <button disabled={busy} onClick={()=>{if(fishKey||groqKey||JSON.stringify(p)!==JSON.stringify(snapshot.preferences)){onNotice("Simpan pengaturan dahulu.");return;}testVoice();}}><Volume2 size={15}/> Tes suara ABUD</button>
        </div></Panel></div>
        <div className="workspace-group" hidden={category!=="permissions"}><Panel title="LAYAR & KONTROL PC">
          <div className="fields">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.enableScreen}
                onChange={(e) => field("enableScreen", e.target.checked)}
              />
              Baca layar saat tugas membutuhkan
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.inspectAfterSearch}
                onChange={(e) => field("inspectAfterSearch", e.target.checked)}
              />
              Otomatis cek layar setelah pencarian
            </label>
            <label>
              Monitor untuk dibaca
              <select
                value={p.screenDisplay}
                onChange={(e) => field("screenDisplay", e.target.value)}
              >
                <option value="">Monitor utama</option>
                {displays.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} · {d.width}×{d.height}
                  </option>
                ))}
              </select>
            </label>
            <p className="help">Analisis layar membutuhkan model vision Ollama lokal yang diatur pada Skill & Model Lokal. Screenshot hanya saat diminta. Gambar atau deskripsi dapat masuk riwayat lokal.</p>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.enableTyping}
                onChange={(e) => field("enableTyping", e.target.checked)}
              />
              Izinkan mengetik atas perintah lo
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.enableTerminal}
                onChange={(e) => field("enableTerminal", e.target.checked)}
              />
              Izinkan perintah terminal (setiap perintah tetap minta persetujuan, perintah berbahaya selalu ditolak)
            </label>
            <label className="checkbox">
              <input type="checkbox" checked={p.privacyGuard} onChange={(e) => field("privacyGuard", e.target.checked)} />
              Jangan baca layar saat aplikasi sandi, bank, OTP, atau jendela browser pribadi terbuka
            </label>
            <label>Kata tambahan yang dilindungi (pisahkan koma, cocok dengan judul jendela)<input value={p.privacyApps} maxLength={1200} onChange={(e) => field("privacyApps", e.target.value)} placeholder="gaji, rekam medis, BPJS" /></label>
            <label className="checkbox"><input type="checkbox" checked={p.enableCamera} onChange={(e) => field("enableCamera", e.target.checked)} /> Izinkan kamera (hanya saat kamu menekan tombol kamera; foto dibaca di komputer ini)</label>
            {api&&<CameraPanel api={api} enabled={!!snapshot.preferences.enableCamera} onNotice={onNotice}/>}
            <button
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  setTargets(await api!.call<typeof targets>("typingTargets")),
                )
              }
            >
              Muat jendela Chrome / Notepad
            </button>
            <label>
              Jendela tujuan pengetikan
              <select
                value={target}
                onChange={(e) =>
                  void run(async () => {
                    const t = await api!.call<{ handle: string } | null>(
                      "selectTypingTarget",
                      e.target.value,
                    );
                    setTarget(t?.handle ?? "");
                  })
                }
              >
                <option value="">Belum dipilih / cabut target</option>
                {target && !targets.some((t) => t.handle === target) && (
                  <option value={target}>
                    Target sesi ini · muat daftar untuk detail
                  </option>
                )}
                {targets.map((t) => (
                  <option key={t.handle} value={t.handle}>
                    {t.app} · {t.title}
                  </option>
                ))}
              </select>
            </label>
            <p className="help">
              Klik kolom tujuan di jendela terpilih sebelum memberi perintah.
              Teks satu baris, tanpa Enter/Tab dan tanpa mengirim form. Target
              harus dipilih ulang setelah restart. Pencarian YouTube/Google
              tidak perlu memilih target: ABUD langsung membuka hasil di Chrome.
            </p>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="mobile"}><Panel title="MOBILE COMPANION / SATU WI-FI">
          <div className="fields">
            <p className="help">
              Aktifkan ABUD di Chrome Android atau Safari iPhone/iPad. Suara PC dijeda
              selama mode ini aktif. Pilih Chat saja atau Chat + Dashboard saat pairing. Koneksi berhenti saat ABUD ditutup; gunakan
              minimize, jangan keluar.
            </p>
            <button
              disabled={pairing || (busy && !phone?.enabled)}
              onClick={() =>
                void run(async () => {
                  setPairing(true);
                  try {
                    const s = await api!.call<PhoneStatus>(
                      phone?.enabled ? "phoneStop" : "phoneStart",
                    );
                    setPhone(s);
                    onPhoneMode(s.enabled);
                  } finally {
                    setPairing(false);
                  }
                })
              }
            >
              {pairing
                ? "Menyiapkan sertifikat…"
                : phone?.enabled
                  ? "Matikan pairing & cabut akses"
                  : "Aktifkan pairing HP"}
            </button>
            {phone?.enabled && (
              <>
                <div><button onClick={()=>void run(async()=>{const result=await api!.call<{name:string;size:number}|null>("mobileShare");if(result)window.alert("Dibagikan ke HP: "+result.name);})}>Bagikan satu file ke HP</button> <button onClick={()=>void run(async()=>{await api!.call("mobileUnshare");window.alert("Akses file dicabut.");})}>Cabut akses file</button></div>
                <div><button onClick={()=>void run(async()=>{const until=await api!.call<number|null>("mobileReceiveArm");if(until)window.alert("Terima satu file sampai "+new Date(until).toLocaleTimeString());})}>Izinkan terima satu file</button> <button onClick={()=>void run(async()=>{const result=await api!.call<{name:string;size:number}|null>("mobileReceiveSave");if(result)window.alert("File disimpan: "+result.name);})}>Simpan file dari HP</button> <button onClick={()=>void run(async()=>{await api!.call("mobileReceiveDiscard");window.alert("Izin dan file menunggu dibuang.");})}>Batalkan penerimaan</button></div>
                <p className="help">Hanya mode Chat + Dashboard. Maksimal 8 MiB per file, berlaku 5 menit. File dari HP menunggu di RAM sampai disimpan secara manual; file yang sudah diunduh tidak dapat ditarik kembali.</p>
                <label>
                  1. Unduh sertifikat dari jaringan pribadi
                  {phone.certificateUrls.map((url) => (
                    <input key={url} readOnly value={url} />
                  ))}
                </label>
                <p className="help">
                  Pasang profil ABUD di Pengaturan iPhone → Umum → VPN &
                  Manajemen Perangkat. Aktifkan kepercayaan di Umum → Mengenai →
                  Pengaturan Kepercayaan Sertifikat. Cocokkan SHA-256 di detail
                  sertifikat sebelum mempercayainya.
                </p>
                <p className="help">
                  Android: Pengaturan → Keamanan dan privasi → Enkripsi &
                  kredensial → Instal sertifikat → Sertifikat CA. Nama menu
                  berbeda menurut merek. Verifikasi sidik jari terlebih dahulu.
                  Buka Chrome setelah sertifikat dipercaya. Jangan abaikan
                  peringatan HTTPS.
                </p>
                <label>
                  Sidik jari sertifikat
                  <textarea readOnly value={phone.fingerprint} rows={3} />
                </label>
                <label>
                  2. Buka alamat HTTPS
                  {phone.urls.map((url) => (
                    <input key={url} readOnly value={url} />
                  ))}
                </label>
                <label>
                  3. Salin kode pairing ke HP
                  <input readOnly value={phone.token} />
                </label>
                <p className="help">
                  Pilih alamat adaptor Wi-Fi jika ada beberapa. Panduan lengkap
                  ada di PANDUAN_MOBILE.md dalam patch. Kode hanya berlaku
                  selama sesi ini. Hanya tindakan PC yang diizinkan di aplikasi
                  yang tersedia.
                </p>
              </>
            )}
            <label className="check">
              <input type="checkbox" checked={!!p.connectOverlay} onChange={(e) => setP({ ...p, connectOverlay: e.target.checked })} />
              Izinkan perangkat tepercaya terhubung dari luar rumah lewat VPN pribadi (Tailscale/WireGuard)
            </label>
            <p className="help">Mati secara bawaan. Jika aktif, PC juga menerima perangkat tepercaya dari alamat VPN pribadi 100.64.0.0/10 setelah pairing HP dinyalakan ulang. Hanya perangkat yang sudah dipasangkan di Wi-Fi yang sama; tanpa kode sesi, tanpa pairing baru, tanpa server ABUD di internet. Simpan pengaturan agar berlaku.</p>
            {!!phone?.remoteUrls?.length && (
              <label>Alamat jarak jauh (VPN pribadi){phone.remoteUrls.map((url) => <input key={url} readOnly value={url} />)}</label>
            )}
            <TrustedDevicesPanel api={api!} bridgeOn={!!phone?.enabled} />
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="personal"}><Panel title="MEMORI PREFERENSI">
          <div className="fields">
            <label>
              Panggilan lo
              <input
                maxLength={60}
                value={p.nickname}
                onChange={(e) => field("nickname", e.target.value)}
              />
            </label>
            <label>
              Gaya ngobrol
              <select
                value={p.conversationStyle}
                onChange={(e) =>
                  field(
                    "conversationStyle",
                    e.target.value as Preferences["conversationStyle"],
                  )
                }
              >
                <option value="casual">Santai</option>
                <option value="formal">Formal</option>
              </select>
            </label>
            <label>
              Panjang respons
              <select
                value={p.responseLength}
                onChange={(e) =>
                  field(
                    "responseLength",
                    e.target.value as Preferences["responseLength"],
                  )
                }
              >
                <option value="short">Singkat</option>
                <option value="balanced">Secukupnya</option>
                <option value="detailed">Rinci</option>
              </select>
            </label>
            <button
              onClick={() => {
                field("nickname", "");
                field("conversationStyle", "casual");
                field("responseLength", "short");
                onNotice(
                  "Memori dikosongkan di formulir. Klik Simpan pengaturan untuk menerapkan.",
                );
              }}
            >
              Kosongkan memori preferensi
            </button>
            <p className="help">
              Tersimpan lintas percakapan dan restart. Preferensi dikirim
              sebagai konteks ke Ollama lokal. Tidak mengambil fakta pribadi dari chat
              secara otomatis.
            </p>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="appearance"}><Panel title="VISUAL ABUD" tag="3D">
          <div className="fields">
            <div className="appearance-preview" role="group" aria-label="Mode visual">
              {([["core","Intelligence Core","Inti 3D abstrak dengan partikel dan jalur energi."],["avatar","Avatar holografik","Sosok ABUD laki-laki berbasis point-cloud, rahang mengikuti suara."]] as const).map(([id,label,desc])=><button type="button" key={id} aria-pressed={p.visualMode===id} onClick={()=>field("visualMode",id)}><strong>{label}</strong><small>{desc}</small></button>)}
            </div>
            <label>Kualitas grafis
              <select value={p.visualQuality} onChange={e=>field("visualQuality",e.target.value as typeof p.visualQuality)}>
                <option value="auto">Otomatis (deteksi perangkat)</option><option value="high">Tinggi</option><option value="balanced">Seimbang</option><option value="low">Hemat daya</option><option value="static">Statis 2D (tanpa WebGL)</option>
              </select>
            </label>
            <label className="range-row">Intensitas animasi <span>{Math.round(p.animationIntensity*100)}%</span>
              <input type="range" min={0} max={1} step={0.05} value={p.animationIntensity} onChange={e=>field("animationIntensity",Number(e.target.value))}/>
            </label>
            <label className="checkbox"><input type="checkbox" checked={p.reducedMotion} onChange={e=>field("reducedMotion",e.target.checked)}/>Reduced motion (render statis, tanpa animasi berkelanjutan)</label>
            <label className="checkbox"><input type="checkbox" checked={p.diagnosticMode} onChange={e=>field("diagnosticMode",e.target.checked)}/>Mode diagnostik (tampilkan data mentah tool di workspace)</label>
            <p className="help">Render 3D berhenti otomatis saat jendela tidak terlihat, menurunkan resolusi saat FPS turun, dan kembali ke tampilan 2D bila WebGL tidak tersedia.</p>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="personal"}><Panel title="QUIET HOURS · LOCAL">
          <div className="fields">
            <label className="checkbox"><input type="checkbox" checked={p.quietHours} onChange={e=>field("quietHours",e.target.checked)}/> Tahan notifikasi tugas dan sapaan otomatis</label>
            <label>Mulai<input type="time" required value={p.quietStart} onChange={e=>{if(e.target.value)field("quietStart",e.target.value);}} disabled={!p.quietHours}/></label>
            <label>Selesai<input type="time" required value={p.quietEnd} onChange={e=>{if(e.target.value)field("quietEnd",e.target.value);}} disabled={!p.quietHours}/></label>
            <p className="help">Waktu lokal PC, bisa melewati tengah malam. Jam sama berarti tidak aktif. Tugas tetap bekerja dan hasil tetap tersimpan; notifikasi yang ditahan tidak diputar ulang. Alarm dan meeting yang dijadwalkan langsung tetap aktif. Klik Simpan pengaturan.</p>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="personal"}><Panel title="TARIF LISTRIK">
          <div className="fields">
            <label>Tarif listrik (Rp per kWh)<input type="number" min={0} max={100000} step={1} value={p.electricityTariff||""} placeholder="Contoh: 1444" onChange={e=>field("electricityTariff",Math.max(0,Math.min(100000,Number(e.target.value)||0)))}/></label>
            <p className="help">Dipakai ABUD Home untuk menghitung perkiraan biaya dari sensor daya dan energi. Lihat angka di tagihan PLN kamu; kosongkan jika tidak ingin ada perkiraan rupiah.</p>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="voice"}><Panel title="PERCAKAPAN HANDS-FREE">
          <div className="fields">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.handsFreeOnStart}
                onChange={(e) => field("handsFreeOnStart", e.target.checked)}
              />
              Langsung mendengarkan saat ABUD dibuka
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.greetOnStart}
                onChange={(e) => field("greetOnStart", e.target.checked)}
              />
              Sapa saat aplikasi dibuka
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.bargeIn}
                onChange={(e) => field("bargeIn", e.target.checked)}
              />
              Interupsi suara saat ABUD berbicara (eksperimental)
            </label>
            <p className="help">
              Gunakan headset. Pembatalan gema aktif, tetapi speaker keras atau
              suara sekitar dapat memotong respons. ABUD menyaring transkripsi
              yang cocok dengan ucapan yang baru diputar. Matikan opsi ini jika
              ABUD sering terpotong sendiri.
            </p>
            <label>
              Jeda akhir ucapan · {(p.silenceMs / 1000).toFixed(2)} detik
              <input
                type="range"
                min="650"
                max="2500"
                step="50"
                value={p.silenceMs}
                onChange={(e) => field("silenceMs", +e.target.value)}
              />
            </label>
            <label>
              Ambang suara · {p.voiceThreshold.toFixed(3)}
              <input
                type="range"
                min="0.005"
                max="0.08"
                step="0.001"
                value={p.voiceThreshold}
                onChange={(e) => field("voiceThreshold", +e.target.value)}
              />
            </label>
            <p className="help">
              Turunkan ambang jika suara pelan tidak terdeteksi; naikkan jika
              suara kipas memicu rekaman. Tambah jeda jika kalimat terpotong.
              Mikrofon ditutup saat memproses ucapan, masuk Settings, dan
              aplikasi disembunyikan. Jika interupsi aktif, mikrofon dibuka saat
              pemutaran suara. Ini bukan wake word: percakapan orang lain di
              dekat mikrofon juga bisa tertangkap.
            </p>
            <label>
              Kosakata transkripsi (nama / istilah khusus; juga untuk dikte lokal)
              <textarea
                rows={3}
                maxLength={500}
                value={p.sttVocabulary}
                onChange={(e) => field("sttVocabulary", e.target.value)}
              />
            </label>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="voice"}><Panel title="AUDIO & HOTKEY">
          <div className="fields">
            <button
              onClick={() =>
                void run(async () => {
                  const s = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                  });
                  s.getTracks().forEach((t) => t.stop());
                  setDevices(await navigator.mediaDevices.enumerateDevices());
                })
              }
            >
              <Mic size={15} /> Izinkan mikrofon & muat perangkat
            </button>
            <label>
              Mikrofon
              <select
                value={p.inputDevice}
                onChange={(e) => field("inputDevice", e.target.value)}
              >
                <option value="">Default sistem</option>
                {devices
                  .filter((d) => d.kind === "audioinput")
                  .map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || d.deviceId}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Speaker
              <select
                value={p.outputDevice}
                onChange={(e) => field("outputDevice", e.target.value)}
              >
                <option value="">Default sistem</option>
                {devices
                  .filter((d) => d.kind === "audiooutput")
                  .map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || d.deviceId}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Hotkey global (tekan untuk mulai/berhenti)
              <input
                value={p.hotkey}
                placeholder="Kosongkan untuk menonaktifkan"
                onChange={(e) => field("hotkey", e.target.value)}
              />
            </label>
            <label>
              Volume ABUD · {Math.round(p.volume * 100)}%
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={p.volume}
                onChange={(e) => field("volume", +e.target.value)}
              />
            </label>
            {(["muted", "autoRead"] as const).map((k) => (
              <label className="checkbox" key={k}>
                <input
                  type="checkbox"
                  checked={p[k]}
                  onChange={(e) => field(k, e.target.checked)}
                />
                {k === "muted" ? "Mute suara ABUD" : "Bacakan respons otomatis"}
              </label>
            ))}
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="permissions"}><Panel title="DESKTOP & IZIN">
          <div className="fields">
            {(
              [
                "reducedMotion",
                "startWithWindows",
                "minimizeToTray",
                "enableTools",
              ] as const
            ).map((k, i) => (
              <label className="checkbox" key={k}>
                <input
                  type="checkbox"
                  checked={p[k]}
                  onChange={(e) => field(k, e.target.checked)}
                />
                {
                  [
                    "Kurangi animasi",
                    "Mulai bersama Windows (aplikasi terpasang)",
                    "Tutup jendela ke system tray",
                    "Izinkan tool PC melalui AI",
                  ][i]
                }
              </label>
            ))}
            <p className="help">
              Aplikasi terdaftar dapat dibuka sesuai izin dan konfirmasi. Tidak ada akses shell bebas. Volume sistem Windows belum didukung.
            </p>
            <button
              onClick={() =>
                void run(async () => {
                  await api!.call("addFolder");
                  await onRefresh();
                })
              }
            >
              <Folder size={15} /> Izinkan folder…
            </button>
            {snapshot.folders.map((f) => (
              <div className="folder-item" key={f.id}>
                <span>{f.label}</span>
                <button
                  aria-label="Cabut izin folder"
                  onClick={() =>
                    void run(async () => {
                      await api!.call("removeFolder", f.id);
                      await onRefresh();
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <p className="help">
              Akses folder dan aplikasi dibatasi oleh izin. Integrasi musik dan smart home tidak tersedia di sini.
            </p>
          </div>
        </Panel></div>
        <div className="workspace-group" hidden={category!=="data"}><Panel title="DATA LOKAL" className="data-panel">
          <div className="data-actions">
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api!.call("clearHistory");
                  await onRefresh();
                })
              }
            >
              Hapus seluruh riwayat…
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api!.call("clearKeys");
                  await onRefresh();
                })
              }
            >
              Hapus API key…
            </button>
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const s = await api!.call<Snapshot>("resetSettings");
                  setP(s.preferences);
                  await onRefresh();
                })
              }
            >
              Reset pengaturan…
            </button>
          </div>
          <p className="help">
            Chat dan transkripsi dapat memakai Groq, dan suara dapat memakai Fish sesuai konfigurasi. Riwayat lokal tidak dienkripsi. Browser, Calendar dan cuaca mengakses jaringan bila digunakan. Hapus riwayat tidak menghapus catatan.
          </p>
          {api&&<SafeUpdatePanel api={api} onNotice={onNotice}/>}
          {api&&<MemoryTransferPanel api={api} onNotice={onNotice}/>}
          {api&&<VoicePrintPanel api={api} onNotice={onNotice}/>}
          {api&&<McpServerPanel api={api} onNotice={onNotice}/>}
          {api&&<BotsPanel api={api} onNotice={onNotice}/>}
        </Panel></div>
      </div>
      </fieldset>
    </div>
  );
}
