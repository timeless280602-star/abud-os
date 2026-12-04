import { z } from "zod";
export const preferencesSchema = z
  .object({
    webEnabled: z.boolean().default(false),
    localFallback: z.boolean().default(true),
    cloudAgent: z.boolean().default(true),
    guardianLevel: z.number().int().min(0).max(3).default(3),
    localStt: z.boolean().default(true),
    localTts: z.boolean().default(true),
    fishFreeVoice: z.boolean().default(false),
    fishVoiceProfile: z.enum(["pending", "original", "free"]).default("pending"),
    groqFreeStt: z.boolean().default(false),
    groqFreeChat: z.boolean().default(false),
    ghostMode: z.boolean().default(false),
    groqPublicResearch: z.boolean().default(false),
    groqSemanticIntent: z.boolean().default(false),
    quickStartReviewed: z.boolean().default(false),
    chatProvider: z.enum(["groq", "jan", "auto", "gemini"]).default("auto"),
    localBackend: z.enum(["jan", "ollama"]).default("ollama"),
    ollamaModel: z.string().trim().max(100).default(""),
    ollamaVisionModel: z.string().trim().max(100).default(""),
    cloudFallback: z.boolean().default(false),
    autoRecallLocal: z.boolean().default(false),
    memoryEmbeddingModel: z.string().trim().max(100).default(""),
    workingMemory: z.boolean().default(true), // Mastra-style profile the model keeps up to date (electron/memory).
    crossChatRecall: z.boolean().default(true), // Recall earlier cloud turns from other chats (BM25, no Ollama).
    computerUse: z.boolean().default(false),
    geminiModel: z.string().trim().max(100).default(""),
    janPort: z.number().int().min(1024).max(65535).default(1337),
    janModel: z.string().trim().max(100).default(""),
    skillBrowser: z.boolean().default(true),
    skillFiles: z.boolean().default(true),
    skillMemory: z.boolean().default(true),
    skillDocuments: z.boolean().default(true),
    skillRuntime: z.string().max(1500).default(""),
    skillPython: z.string().max(1500).default(""),
    skillNode: z.string().max(1500).default("node"),
    skillFolders: z.array(z.string().max(1500)).max(20).default([]),
    upscaylExe: z.string().max(1500).default(""),
    upscaylModels: z.string().max(1500).default(""),
    buzzExe: z.string().max(1500).default(""),
    meetilyExe: z.string().max(1500).default(""),
    wakeModel: z.string().max(1500).default(""),
    visionModel: z.string().trim().min(1).max(100).default("qwen/qwen3.8-27b"),
    enableScreen: z.boolean().default(true),
    screenDisplay: z.string().max(100).default(""),
    enableTyping: z.boolean().default(true),
    enableTerminal: z.boolean().default(false),
    liveTranscript: z.boolean().default(true),
    ownerVoiceOnly: z.boolean().default(false),
    mcpServer: z.boolean().default(false),
    privacyGuard: z.boolean().default(true),
    enableCamera: z.boolean().default(false),
    privacyApps: z.string().max(1200).default(""),
    inspectAfterSearch: z.boolean().default(true),
    groqModel: z.string().trim().min(1).max(100).default("openai/gpt-oss-20b"),
    sttModel: z
      .enum(["whisper-large-v3-turbo", "whisper-large-v3"])
      .default("whisper-large-v3"),
    fishModel: z
      .string()
      .regex(/^[a-zA-Z0-9.-]{1,80}$/)
      .default("s2.1-pro-free"),
    sttLanguage: z.enum(["auto", "id", "en", "ar"]).default("auto"),
    bargeIn: z.boolean().default(false),
    nickname: z.string().trim().max(60).default("Bos"),
    conversationStyle: z.enum(["casual", "formal"]).default("casual"),
    responseLength: z.enum(["short", "balanced", "detailed"]).default("short"),
    handsFreeOnStart: z.boolean().default(true),
    connectOverlay: z.boolean().default(false),
    selfCheck: z.boolean().default(true),
    electricityTariff: z.number().min(0).max(100000).default(0),
    cloudDailyLimit: z.number().int().min(0).max(100000).default(0),
    routerEnabled: z.boolean().default(false),
    routerBaseUrl: z.string().trim().max(300).default("http://127.0.0.1:20128/v1"),
    routerModel: z.string().trim().max(120).default("Abud-Combo"),
    abudServerEnabled: z.boolean().default(false),
    abudServerUrl: z.string().trim().max(300).default("http://127.0.0.1:8765"),
    greetOnStart: z.boolean().default(true),
    quietHours: z.boolean().default(false),
    quietStart: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).default("23:00"),
    quietEnd: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).default("07:00"),
    voiceThreshold: z.number().min(0.005).max(0.08).default(0.018),
    silenceMs: z.number().int().min(650).max(2500).default(1100),
    sttVocabulary: z
      .string()
      .max(500)
      .default(
        "Percakapan bahasa Indonesia sehari-hari. ABUD, Bos Bara, gue, lo, Notepad, kalkulator, Discord, YouTube.",
      ),
    voiceId: z.string().trim().max(150).default(""),
    inputDevice: z.string().max(300).default(""),
    outputDevice: z.string().max(300).default(""),
    hotkey: z.string().max(80).default("CommandOrControl+Shift+Space"),
    volume: z.number().min(0).max(1).default(0.8),
    muted: z.boolean().default(false),
    autoRead: z.boolean().default(true),
    reducedMotion: z.boolean().default(false),
    visualMode: z.enum(["core", "avatar"]).default("core"),
    visualQuality: z.enum(["auto", "high", "balanced", "low", "static"]).default("auto"),
    animationIntensity: z.number().min(0).max(1).default(0.7),
    diagnosticMode: z.boolean().default(false),
    startWithWindows: z.boolean().default(false),
    minimizeToTray: z.boolean().default(false),
    enableTools: z.boolean().default(true),
  })
  .strict();
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaults = preferencesSchema.parse({});
export type State =
  | "idle"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "executing"
  | "error";
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: string;
  interrupted?: boolean;
  cloudChat?: boolean; // Previous successful Groq turn; never infer consent from legacy history.
  cloudTopicStart?: boolean; // A fresh dialogue topic; do not include older turns in cloud context.
  cloudPublicContext?: boolean; // Derived from public workspace; require current public-research consent to reuse.
  inputMode?: "voice" | "text";
  screenshot?: string;
}
export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  updated: string;
}
export interface Note {
  id: string;
  title: string;
  body: string;
  at: string;
}
export interface Activity {
  id: string;
  at: string;
  label: string;
  status: "success" | "unverified" | "failed" | "cancelled";
  detail: string;
}
export interface Metrics {
  cpu: number;
  ram: number;
  usedGB: number;
  totalGB: number;
  cores: number;
  platform: string;
  hostname: string;
  uptime: number;
}
export interface PhoneStatus {
  enabled: boolean;
  urls: string[];
  /** Remote Connect over a private overlay VPN (only when enabled by the owner). */
  remoteUrls?: string[];
  certificateUrls: string[];
  token: string;
  fingerprint: string;
}
export interface Snapshot {
  preferences: Preferences;
  hasGroqKey: boolean;
  hasRouterKey?: boolean;
  hasAbudServerKey?: boolean;
  hasJanKey: boolean;
  hasGeminiKey: boolean;
  hasWebKey?: boolean;
  hasFishKey: boolean;
  secureStorage: boolean;
  conversations: Conversation[];
  notes: Note[];
  activity: Activity[];
  folders: { id: string; label: string }[];
  hotkeyError: string;
}
export type SetupStepStatus = "pending" | "running" | "done" | "failed" | "skipped";
export interface SetupStep {
  id: string;
  label: string;
  status: SetupStepStatus;
  detail?: string;
  /** Bytes; only present when the source reports real progress (never estimated). */
  completed?: number;
  total?: number;
}
export interface SetupProgress {
  active: boolean;
  steps: SetupStep[];
  message: string;
  startedAt: number;
  finishedAt?: number;
  cancelled?: boolean;
}
export type AppEvent =
  | { type: "setup"; progress: SetupProgress }
  | { type: "state"; state: State }
  | { type: "provider"; provider: "groq" | "jan" | "ollama" | "gemini" | "9router" }
  | { type: "macSetup" }
  | { type: "approvals" }
  | { type: "delta"; chatId: string; text: string }
  | { type: "changed" }
  | { type: "handoff"; chatId: string; title: string; device: string }
  | { type: "reauth"; id: string; title: string; detail: string; done?: boolean }
  | { type: "hotkey" }
  | { type: "meetingReady" }
  | { type: "emergency"; locked: boolean; reason: string }
  | { type: "desktopTask"; active: boolean }
  | { type: "taskStep"; chatId: string; count: number; max: number; label: string; status: "running" | "success" | "unverified" | "failed" | "done" }
  | {
      type: "wake";
      status: "ready" | "detected" | "stopped" | "error";
      message?: string;
    };
export interface API {
  call<T = unknown>(method: string, input?: unknown): Promise<T>;
  subscribe(cb: (event: AppEvent) => void): () => void;
}
export const idSchema = z.string().uuid();
export const calendarInputSchema = z.object({title:z.string().trim().min(1).max(160),start:z.string().max(50),end:z.string().max(50),reminderMinutes:z.number().int().min(0).max(40320),meet:z.boolean()}).strict();
const voiceInputSchema = z
    .object({
      bytes: z
        .instanceof(Uint8Array)
        .refine((b) => b.length >= 100 && b.length <= 12 * 1024 * 1024),
      mime: z.enum(["audio/webm", "audio/ogg", "audio/mp4", "audio/wav"]),
    })
    .strict();
export const ipcSchemas = {
  connectDevices:z.undefined(), connectPairStart:z.undefined(), connectPairCancel:z.undefined(),
  connectDevice:z.object({id:z.string().min(1).max(64),op:z.enum(["rename","suspend","resume","revoke","remove","permissions"]),name:z.string().max(60).optional(),permissions:z.array(z.enum(["chat","voice","home:read","home:low","home:moderate","home:high","computer:tasks","computer:control","files","memory"])).max(10).optional()}).strict(),
  homeLimits:z.object({remoteEnabled:z.boolean(),climate:z.object({min:z.number().int().min(16).max(32),max:z.number().int().min(16).max(32)}).strict().optional(),maxVolume:z.number().int().min(0).max(100).optional()}).strict(),
  homeAlias:z.object({deviceId:z.string().regex(/^(?:ha|sim):[a-z_]+\.[a-z0-9_]+$/),aliases:z.array(z.string().max(40)).max(8)}).strict(),
  homeSceneDelete:z.string().regex(/^taught:[a-z0-9]{4,20}$/),
  homeRoutine:z.object({id:z.string().uuid(),op:z.enum(["enable","disable","delete"])}).strict(),
  reauthAnswer:z.object({id:z.string().uuid(),pin:z.string().max(12).nullable()}).strict(),
  ownerPinStatus:z.undefined(),
  ownerPinSet:z.object({pin:z.string().max(12),current:z.string().max(12).optional()}).strict(),
  ownerPinClear:z.object({current:z.string().max(12)}).strict(),
  pcControl:z.object({action:z.enum(["status","lock","volume_up","volume_down","mute","play_pause","emergency_stop"])}).strict(),
  approvals:z.undefined(),
  approvalDecide:z.object({id:z.string().uuid(),allow:z.boolean()}).strict(),
  miniToggle:z.undefined(), miniStatus:z.undefined(), miniOpenMain:z.undefined(), miniClose:z.undefined(),
  miniAsk:z.object({text:z.string().trim().min(1).max(4000)}).strict(),
  guardianLog:z.object({filter:z.enum(["semua","disetujui","ditolak","simulasi","gagal"]).optional(),level:z.union([z.literal(0),z.literal(1),z.literal(2),z.literal(3),z.literal(4)]).optional(),limit:z.number().int().min(1).max(200).optional()}).strict().optional(),
  usageReport:z.undefined(),
  missionStatus:z.undefined(), pulse:z.undefined(), ghostSet:z.object({on:z.boolean()}), contextMode:z.object({mode:z.enum(["rapat","fokus","game","cepat","dalam","lokal","otonom"]).nullable()}).optional(),
  handoffToPc:z.object({chatId:z.string().uuid()}).strict(),
  handoffPull:z.undefined(),
  handoffToPhone:z.object({chatId:z.string().uuid(),deviceId:z.string().min(1).max(64)}).strict(),
  handoffTargets:z.undefined(),
  skillGalleryList:z.undefined(),
  skillGalleryInstall:z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  skillPackExport:z.undefined(),
  skillPackImport:z.undefined(),
  studioList:z.undefined(),
  studioHistory:z.string().uuid(),
  studioSave:z.object({parentId:z.string().uuid().optional(),format:z.enum(["docx","pdf","xlsx","pptx","md"]),title:z.string().trim().min(1).max(200),body:z.string().max(50000),rows:z.array(z.array(z.union([z.string().max(2000),z.number()])).max(30)).max(500).optional()}).strict(),
  studioReveal:z.string().uuid(),
  studioOpen:z.string().uuid(),
  studioForget:z.string().uuid(),
  fileIndexBuild:z.undefined(),
  fileSearch:z.string().trim().min(1).max(200),
  usageClear:z.undefined(),
  inboxList:z.object({source:z.enum(["monitor","reminder","task","home","connect","gmail"]).optional(),unread:z.boolean().optional()}).strict().optional(),
  inboxMark:z.union([z.literal("all"),z.string().uuid()]),
  inboxClearRead:z.undefined(), inboxGmail:z.undefined(), monitorList:z.undefined(),
  macSetupStatus:z.undefined(), macSetupRequest:z.enum(["all","microphone","screen","accessibility","automation","notifications"]), macSetupFinish:z.undefined(),
  deviceAccessStatus:z.undefined(), deviceAccessGrant:z.undefined(), deviceAccessRevoke:z.undefined(),
  monitorFromText:z.string().trim().min(5).max(300),
  monitorToggle:z.object({id:z.string().uuid(),enabled:z.boolean()}).strict(),
  monitorRemove:z.string().uuid(),
  syncPull:z.object({cursor:z.object({epoch:z.string().max(32),seq:z.number().int().min(0)}).strict().optional()}).strict(),
  syncWrite:z.discriminatedUnion("op",[
    z.object({opId:z.string().min(8).max(64),op:z.literal("reminderAdd"),title:z.string().trim().min(1).max(160),due:z.number().int()}).strict(),
    z.object({opId:z.string().min(8).max(64),op:z.literal("taskControl"),id:z.string().min(1).max(100),action:z.enum(["pause","resume","cancel"]),version:z.number().int().min(1)}).strict(),
  ]),
  homeStatus:z.undefined(), homeDisconnect:z.undefined(), homeSimulator:z.boolean(),
  homeConnect:z.object({url:z.string().trim().min(8).max(300),token:z.string().trim().min(20).max(1000)}).strict(),
  homeAct:z.object({deviceId:z.string().regex(/^(?:ha|sim):[a-z_]+\.[a-z0-9_]+$/),action:z.enum(["power_on","power_off","toggle","set_brightness","set_temperature","set_hvac_mode","set_volume","volume_step","mute","select_source","play","pause","stop","open","close","set_position","lock","unlock","start","return_home"]),params:z.record(z.string().max(30),z.union([z.number().finite(),z.string().max(60),z.boolean()])).optional()}).strict(),
  emergencyStop:z.undefined(), emergencyResume:z.undefined(), emergencyStatus:z.undefined(), diagnostics:z.undefined(),
  googleWorkspaceStatus: z.undefined(),
  googleWorkspaceConnect: z.array(z.enum(["gmail","calendar","drive","docs","sheets","slides","meet","tasks","contacts","youtube"])).max(10),
  googleWorkspaceRun: z.object({operation:z.enum(["gmailList","gmailRead","gmailDraft","gmailSend","calendarList","driveList","docsCreate","sheetsCreate","slidesCreate","meetCreate","tasksList","tasksCreate","contactsList","youtubeList"]),query:z.string().max(300).optional(),id:z.string().max(256).optional(),title:z.string().max(160).optional(),body:z.string().max(50000).optional(),to:z.string().max(254).optional()}).strict(),
  calendarStatus: z.undefined(), calendarConnect: z.undefined(), calendarDisconnect: z.undefined(), calendarUpcoming: z.undefined(),
  calendarCreate: calendarInputSchema,
  calendarAvailability: z.object({start:z.string().max(50),end:z.string().max(50),durationMinutes:z.number().int().min(15).max(240)}).strict(),
  meetingArm: z.string().min(1).max(1024), meetingArmStatus: z.undefined(), meetingDisarm: z.undefined(),
  meetingVoicePrompt: z.enum(["join","observe"]), meetingVoiceAnswer: z.string().trim().min(1).max(200), meetingVoiceCapture: z.undefined(), meetingVoiceCancel: z.undefined(),
  meetingFrame: z.instanceof(Uint8Array).refine(b=>b.length>4&&b.length<=700000),
  mobileDashboard: z.undefined(), mobileFile: z.undefined(), mobileShare: z.undefined(), mobileUnshare: z.undefined(), mobileReceiveArm:z.undefined(), mobileReceiveSave:z.undefined(), mobileReceiveDiscard:z.undefined(), mobileUpload:z.object({name:z.string().max(180),size:z.number().int().min(1).max(8*1024*1024),base64:z.string().max(11184812),sha256:z.string().length(64)}).strict(),
  meetingExport: z.object({format:z.enum(["docx","pdf"]),title:z.string().trim().min(1).max(160),transcript:z.string().max(200000),summary:z.string().max(50000)}).strict(),
  alarmTest: z.undefined(),
  alarmStop: z.undefined(),
  saveScreenshot: z.object({chatId:idSchema,messageId:idSchema}).strict(),
  taskList: z.undefined(),
  taskAdd: z.object({title:z.string().trim().min(1).max(160),kind:z.enum(["reminder","resource","dataset","ai","briefing","research"]),due:z.number().int().positive(),repeatMinutes:z.number().int().min(0).max(43200),priority:z.enum(["low","normal","high"]).optional(),retryResourceOnce:z.boolean().optional(),path:z.string().max(4096).optional(),sheet:z.string().max(100).optional(),prompt:z.string().trim().min(1).max(4000).optional()}).strict(),
  taskControl: z.object({id:idSchema,action:z.enum(["pause","resume","cancel","retry","delete"])}).strict(),
  taskPauseAll: z.boolean(),
  taskPickDataset: z.undefined(),
  reminderList: z.undefined(),
  reminderAdd: z.object({title:z.string().trim().min(1).max(160),due:z.number().finite()}).strict(),
  reminderCancel: idSchema,
  meetingTranscribe: z.object({bytes:z.instanceof(Uint8Array).refine(b=>b.length>=100&&b.length<=12*1024*1024)}).strict(),
  meetingSummary: z.string().trim().min(1).max(16000),
  captureScreenshot: idSchema,
  screenRecordingLog: z.object({chatId:idSchema, kind:z.enum(["request","success","cancel","failed","stop","invalid"]), seconds:z.number().int().min(1).max(120).optional(), text:z.string().trim().min(1).max(12000).optional(), inputMode:z.enum(["text","voice"]).optional()}).strict(),
  saveRecording: z.instanceof(Uint8Array).refine(b => b.length > 0 && b.length <= 64 * 1024 * 1024),
  importedSkillList: z.undefined(),
  importedSkillAdd: z.undefined(),
  importedSkillRemove: z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/),
  skillStatus: z.undefined(),
  voiceStatus: z.undefined(),
  platformCapabilities: z.undefined(),
  backupList: z.undefined(),
  backupCreate: z.undefined(),
  memoryExport: z.string().min(8).max(200),
  memoryImportPreview: z.string().min(1).max(200),
  memoryImportApply: z.undefined(),
  memoryTidy: z.undefined(),
  voicePrintGet: z.undefined(),
  cameraArm: z.undefined(),
  botStatus: z.undefined(),
  botSet: z.object({ kind: z.enum(['telegram', 'discord']), token: z.string().min(10).max(200) }).strict(),
  botForget: z.enum(['telegram', 'discord']),
  botPairCode: z.undefined(),
  cameraAsk: z.object({ mode: z.enum(['describe', 'read', 'watch']), question: z.string().max(500), frames: z.array(z.string().max(5_600_000)).min(1).max(3) }).strict(),
  mcpStatus: z.undefined(),
  finalTestGet: z.undefined(),
  offlineStatus: z.undefined(),
  offlineSet: z.object({ enabled: z.boolean(), model: z.string().max(40).optional() }).strict(),
  offlineDownload: z.string().regex(/^[a-z0-9.-]{1,40}$/),
  offlineCancel: z.undefined(),
  offlineRemove: z.string().regex(/^[a-z0-9.-]{1,40}$/),
  finalTestSet: z.object({ id: z.string().regex(/^[0-9a-z]{1,12}$/), result: z.object({ status: z.enum(['ok', 'fail', 'skip']), note: z.string().max(1000), at: z.string().max(40), text: z.string().max(600), section: z.string().max(120) }).strict().nullable() }).strict(),
  finalTestReset: z.undefined(),
  problemReport: z.string().max(2000).optional(),
  mcpSet: z.boolean(),
  mcpRotate: z.undefined(),
  voicePrintClear: z.undefined(),
  voicePrintSave: z.object({ version: z.literal(1), center: z.array(z.number().finite()).length(19), scale: z.array(z.number().finite().positive()).length(19), threshold: z.number().finite().positive().max(5), clips: z.number().int().min(2).max(10) }).strict(),
  backupRestore: z.string().regex(/^\d{8}T\d{6}-[a-z0-9-]{1,40}$/i),
  updateCheck: z.undefined(),
  updateDownload: z.enum(["patch","full"]),
  updateInstall: z.undefined(),
  skillHealth: z.undefined(),
  skillInstallOffice: z.undefined(),
  modelSetup: z.undefined(),
  setupStatus: z.undefined(),
  setupCancel: z.undefined(),
  resourceStatus: z.undefined(),
  skillPick: z.enum([
    "folder",
    "runtime",
    "python",
    "node",
    "upscayl",
    "models",
    "buzz",
    "meetily",
    "wake",
  ]),
  skillProbe: z.enum(["browser", "files", "memory", "meetily"]),
  skillOutput: z.undefined(),
  wakeStart: z.undefined(),
  wakeStop: z.undefined(),
  testJan: z.undefined(),
  displays: z.undefined(),
  typingTargets: z.undefined(),
  selectTypingTarget: z.string().max(100),
  typingTarget: z.undefined(),
  phoneStart: z.undefined(),
  phoneStop: z.undefined(),
  phoneStatus: z.undefined(),
  snapshot: z.undefined(),
  contextList: z.string().min(1).max(256),
  contextClear: z.string().min(1).max(256).optional(),
  metrics: z.undefined(),
  saveSettings: z
    .object({
      preferences: preferencesSchema,
      groqKey: z.string().trim().max(512).optional(),
      routerKey: z.string().trim().max(512).optional(),
      abudServerKey: z.string().trim().max(512).optional(),
      fishKey: z.string().trim().max(512).optional(),
      janKey: z.string().trim().max(512).optional(),
      geminiKey: z.string().trim().max(512).optional(),
      webKey: z.string().trim().max(512).optional(),
    })
    .strict(),
  clearKeys: z.undefined(),
  resetSettings: z.undefined(),
  newChat: z.undefined(),
  deleteChat: idSchema,
  clearHistory: z.undefined(),
  exportChat: idSchema,
  chat: z
    .object({ chatId: idSchema, text: z.string().trim().min(1).max(12000), inputMode: z.enum(["voice", "text"]).optional(), workspaceVisible: z.boolean().optional() })
    .strict(),
  stop: z.undefined(),
  transcribe: voiceInputSchema,
  dictate: voiceInputSchema,
  transcribePartial: voiceInputSchema,
  tts: z.string().trim().min(1).max(1800),
  ttsStream: z.string().trim().min(1).max(1800),
  ttsLocal: z.string().trim().min(1).max(1800),
  testGroq: z.undefined(),
  addFolder: z.undefined(),
  removeFolder: idSchema,
  saveNote: z
    .object({
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().min(1).max(12000),
    })
    .strict(),
  deleteNote: idSchema,
  action: z.object({ name: z.string().max(50), args: z.unknown() }).strict(),
} as const;
export type Method = keyof typeof ipcSchemas;
