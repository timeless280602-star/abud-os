import { agentProfiles } from "../shared/agent-profiles";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Activity, Cpu, Folder, Layers, Mic, FileText, Wrench } from "lucide-react";
import type { API, Preferences } from "../shared/contracts";
type ResourceStatus = {freeGiB:number;totalGiB:number;mainRssMiB:number;gpus:{name:string;totalMiB:number;usedMiB:number;utilization:number|null}[];macGpu?:{name:string;utilization:number|null;inUseMiB:number|null}[];advice:string[]};
type Status = {
  runtime: string;
  python: string;
  runtimeFound: boolean;
  pythonFound: boolean;
  wakeFound: boolean;
  wakeActive: boolean;
  output: string;
};
// Manifest v2 health labels (same wording as electron/skill-manifest.ts HEALTH_LABEL).
const HEALTH:Record<string,string>={siap:"Siap di perangkat ini","butuh-pengaturan":"Perlu pengaturan","butuh-izin-macos":"Perlu izin macOS","tidak-didukung":"Tidak didukung di perangkat ini",diblokir:"Diblokir Guardian"};
export function SkillsPanel({
  api,
  category,
  p,
  setP,
  save,
  onNotice,
}: {
  api: API;
  category: string;
  p: Preferences;
  setP: Dispatch<SetStateAction<Preferences>>;
  save: () => Promise<void>;
  onNotice: (s: string) => void;
}) {
  const [imports,setImports]=useState<{name:string;description:string;license:string;manifest?:{version?:string;os?:string[];arch?:string[];minAbud?:string};health?:{status:string;issues:string[]}}[]>();
  const [importError,setImportError]=useState("");
  const [gallery,setGallery]=useState<{name:string;title:string;category:string;description:string;installed:boolean;review:string[]}[]>();
  const refreshImports=async()=>{try{setImports(await api.call<NonNullable<typeof imports>>("importedSkillList"));setImportError("");}catch(e){setImportError(e instanceof Error?e.message:"Registry skill gagal dibaca.");}};
  const [status, setStatus] = useState<Status>();
  const [working, setWorking] = useState(false);
  const [health,setHealth]=useState<Record<string,string|null>>();
  const [resources,setResources]=useState<ResourceStatus>();
  const refresh = async () => setStatus(await api.call<Status>("skillStatus"));
  useEffect(() => {
    void refresh().catch(() => {});
    void refreshImports();
    void api.call<NonNullable<typeof gallery>>("skillGalleryList").then(setGallery,()=>{});
    return api.subscribe((e) => {
      if (e.type === "wake") {
        onNotice(
          e.message ||
            {
              ready: "Wake word siap. Ucapkan kata pemicu model.",
              detected: "Pemicu terdengar. Mulai ngobrol.",
              stopped: "Wake word berhenti.",
              error: "Wake word gagal.",
            }[e.status],
        );
        void refresh().catch(() => {});
      }
    });
  }, []);
  const run = async (fn: () => Promise<void>) => {
    setWorking(true);
    try {
      await fn();
      await refresh();
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "Gagal");
    } finally {
      setWorking(false);
    }
  };
  const field = <K extends keyof Preferences>(k: K, v: Preferences[K]) =>
    setP(previous => ({ ...previous, [k]: v }));
  const pick = async (kind: string, key?: keyof Preferences) => {
    const value = await api.call<string | null>("skillPick", kind);
    if (!value) return;
    if (kind === "folder")
      setP(previous => ({...previous, skillFolders: Array.from(new Set([...previous.skillFolders, value])).slice(0,20)}));
    else if (key) setP(previous => ({ ...previous, [key]: value }));
  };
  return (
    <section className="workspace-skills" hidden={!(["overview","ai","permissions","skills","voice"].includes(category))}>
      <details className="workspace-agent-details" hidden={category!=="skills"}>
        <summary>Profil agent lokal (opsional)</summary>
        <p>Pakai perintah berikut di chat desktop untuk satu giliran. Ollama diperlukan; pengaturan dan profil suara biasa tidak berubah.</p>
        {agentProfiles.map(profile=><div key={profile.id}><strong>{profile.title}</strong><p>{profile.description}</p><small><code>/agent {profile.id} instruksi</code></small></div>)}
      </details>
      <p className="help workspace-runtime-note" hidden={category!=="skills"}>Runtime MCP browser/file/memori masih memakai SETUP_SKILLS.ps1. Status file ditemukan belum berarti koneksi lulus tes.</p>
      <fieldset disabled={working} className="workspace-form">
        <div className="settings-grid workspace-skill-grid">
          <section className="fields workspace-skill-card" hidden={category!=="skills"}>
            <h4><Layers size={20}/> Skill Library · Preview</h4>
            <p>Impor panduan SKILL.md lokal dari sumber tepercaya. Teks saja, tanpa script, akses tool, atau cloud chat. Model Ollama diperlukan.</p>
            <button onClick={()=>void run(async()=>{onNotice(await api.call<string>("importedSkillAdd"));await refreshImports();})}>Impor SKILL.md</button>
            <button onClick={()=>void run(refreshImports)}>Muat ulang daftar</button>
            {importError&&<p role="alert">{importError}</p>}
            {!importError&&imports===undefined&&<small>Memuat daftar…</small>}
            {imports?.length===0&&<small>Belum ada skill impor.</small>}
            {imports?.map(skill=><div key={skill.name}><strong>{skill.name}</strong><p>{skill.description}</p><small>Lisensi: {skill.license} (deklarasi){skill.manifest?.version?` · v${skill.manifest.version}`:""}{skill.manifest?.os?` · ${skill.manifest.os.join("/")}`:""}</small>{skill.health&&<p className={skill.health.status==="siap"?"ok":"warn"}>{HEALTH[skill.health.status]??skill.health.status}{skill.health.issues.length?`: ${skill.health.issues.join(" ")}`:""}</p>}<p>Di chat desktop: <code>/skill {skill.name} instruksi</code></p><button aria-label={`Hapus skill ${skill.name}`} onClick={()=>void run(async()=>{onNotice(await api.call<string>("importedSkillRemove",skill.name));await refreshImports();})}>Hapus skill</button></div>)}
          </section>
          <section className="fields workspace-skill-card skill-gallery" hidden={category!=="skills"}>
            <h4><Layers size={20}/> Galeri skill</h4>
            <p>Panduan siap pakai buatan ABUD, teks saja, diperiksa Skill Guardian yang sama. Pasang lalu pakai di chat: <code>/skill nama instruksi</code>. Bagikan skill ke PC lain lewat paket JSON.</p>
            <ul>{gallery?.map(g=><li key={g.name}><div><strong>{g.title}</strong> <small>{g.category}</small><p>{g.description}</p></div>{g.installed?<small>Terpasang</small>:<button onClick={()=>void run(async()=>{onNotice(await api.call<string>("skillGalleryInstall",g.name));await refreshImports();setGallery(await api.call<NonNullable<typeof gallery>>("skillGalleryList"));})}>Pasang</button>}</li>)}</ul>
            <div className="row">
              <button onClick={()=>void run(async()=>{onNotice(await api.call<string>("skillPackExport"));})}>Ekspor paket skill</button>
              <button onClick={()=>void run(async()=>{onNotice(await api.call<string>("skillPackImport"));await refreshImports();setGallery(await api.call<NonNullable<typeof gallery>>("skillGalleryList"));})}>Impor paket skill</button>
            </div>
          </section>
          <section className="fields workspace-skill-card" hidden={category!=="skills"}>
            <h4><FileText size={20}/> Office Skill Center</h4>
            <p>Word, PDF, Excel, PowerPoint dan Faster Whisper. Python 3.11 perlu tersedia; setup meminta izin sebelum download.</p>
            <button onClick={()=>void run(async()=>{await save();setHealth(await api.call<Record<string,string|null>>("skillHealth"));})}>Periksa paket lokal</button>
            {health&&Object.entries(health).map(([name,version])=><small key={name}>{name}: {version||"belum terpasang"}</small>)}
            <button onClick={()=>void run(async()=>{await save();const message=await api.call<string>("skillInstallOffice");onNotice(message);if(message!=="Setup dibatalkan.")setHealth(await api.call<Record<string,string|null>>("skillHealth"));})}>Siapkan Office & Voice</button>
            <small>Status paket bukan bukti seluruh fungsi berjalan; uji dokumen setelah instalasi.</small>
          </section>
          <section className="fields workspace-skill-card" hidden={category!=="overview"}>
            <h4><Activity size={20}/> Resource Monitor</h4>
            <button onClick={()=>void run(async()=>{setResources(await api.call<ResourceStatus>("resourceStatus"));})}>Cek RAM & GPU</button>
            {!resources&&<p className="workspace-empty">Belum ada snapshot. Klik Cek RAM & GPU.</p>}
            {resources&&<><div className="workspace-resource-meter"><strong>RAM terpakai</strong><span>{Math.max(0,resources.totalGiB-resources.freeGiB).toFixed(1)} / {resources.totalGiB.toFixed(1)} GiB</span><progress max={Math.max(1,resources.totalGiB)} value={Math.max(0,Math.min(resources.totalGiB,resources.totalGiB-resources.freeGiB))}/></div>{resources.gpus.map((g,i)=><div className="workspace-resource-meter" key={i}><strong>{g.name}</strong><span>{g.usedMiB} / {g.totalMiB} MiB VRAM</span><progress max={Math.max(1,g.totalMiB)} value={Math.max(0,Math.min(g.totalMiB,g.usedMiB))}/></div>)}<small>RAM bebas: {resources.freeGiB.toFixed(1)} / {resources.totalGiB.toFixed(1)} GiB</small><small>ABUD main process RSS: {resources.mainRssMiB.toFixed(0)} MiB (bukan total Electron)</small>{resources.gpus.map((g,i)=><small key={i}>{g.name}: {g.usedMiB} / {g.totalMiB} MiB VRAM · GPU {g.utilization===null?"N/A":g.utilization+"%"}</small>)}{resources.macGpu?.map((g,i)=><div className="workspace-resource-meter" key={"m"+i}><strong>{g.name}</strong><span>GPU {g.utilization===null?"N/A":g.utilization+"%"}{g.inUseMiB===null?"":` · ${g.inUseMiB} MiB memori bersama`}</span><progress max={100} value={g.utilization??0}/></div>)}{resources.advice.map(t=><p key={t}>{t}</p>)}</>}
            <small>Snapshot manual, tidak menghentikan atau mengubah proses apa pun.</small>
          </section>
          <section className="fields workspace-skill-card" hidden={category!=="ai"}>
            <h4><Cpu size={20}/> AI Provider / Chat lokal</h4>
            <p>Ollama lokal · port 11434. Groq Free Chat dikelola di panel Intelligence; Jan tidak digunakan.</p>
            <label>Model chat Ollama (kosong = otomatis)<input value={p.ollamaModel} onChange={e=>field("ollamaModel",e.target.value)} placeholder="Otomatis / qwen3:4b"/></label>
            <label>Model vision Ollama lokal (opsional)<input value={p.ollamaVisionModel} onChange={e=>field("ollamaVisionModel",e.target.value)} placeholder="Nama dari ollama list"/></label>
            <button
              onClick={() =>
                void run(async () => {
                  await save();
                  const r = await api.call<{ models: string[] }>("testJan");
                  onNotice("Server lokal tersambung. Model: " + r.models.join(", "));
                })
              }
            >
              Simpan & tes server lokal
            </button>
            <p>
              Model harus tersedia di Ollama. Chat lokal dapat menjalankan tools jika model mendukungnya. Vision dan embedding memerlukan model terunduh.
            </p>
          </section>
          <section className="fields workspace-skill-card" hidden={category!=="permissions"}>
            <h4><Folder size={20}/> Browser, file, memori & dokumen</h4>
            {(
              [
                ["skillBrowser", "Playwright / Chrome terpisah"],
                ["skillFiles", "Baca & tulis folder pilihan"],
                ["skillMemory", "Memori lokal sesuai permintaan"],
                ["skillDocuments", "Baca dan buat dokumen"],
              ] as const
            ).map(([key, label]) => (
              <label className="checkbox" key={key}>
                <input
                  type="checkbox"
                  checked={p[key]}
                  onChange={(e) => field(key, e.target.checked)}
                />
                {label}
              </label>
            ))}
            <p>
              Runtime:{" "}
              {status?.runtimeFound ? "file ditemukan" : "belum ditemukan"} ·
              Python:{" "}
              {status?.pythonFound ? "file ditemukan" : "belum ditemukan"}
            </p>
            <small>{status?.runtime}</small>
            {(["browser", "files", "memory"] as const).map(
              (name) => (
                <button
                  key={name}
                  onClick={() =>
                    void run(async () => {
                      await save();
                      const r = await api.call<{ tools: string[] }>(
                        "skillProbe",
                        name,
                      );
                      onNotice(
                        `${name}: tersambung, ${r.tools.length} tool tersedia.`,
                      );
                    })
                  }
                >
                  Tes koneksi {name}
                </button>
              ),
            )}
            <button onClick={() => void run(() => pick("folder"))}>
              Tambah folder baca/tulis skill
            </button>
            {p.skillFolders.map((folder) => (
              <div key={folder}>
                <small>{folder}</small>{" "}
                <button
                  onClick={() =>
                    field(
                      "skillFolders",
                      p.skillFolders.filter((f) => f !== folder),
                    )
                  }
                >
                  Lepas
                </button>
              </div>
            ))}
            <button
              onClick={() =>
                void run(async () => {
                  await api.call("skillOutput");
                })
              }
            >
              Buka folder hasil ABUD
            </button>
            <DeviceAccessCard api={api} onNotice={onNotice} />
          </section>
          <section className="fields workspace-skill-card" hidden={category!=="skills"}>
            <h4><Wrench size={20}/> Aplikasi pendukung</h4>
            {(
              [
                ["upscayl", "upscaylExe", "Upscayl CLI (upscayl-bin.exe; di Mac cukup Upscayl.app)"],
                ["models", "upscaylModels", "Folder models Upscayl (di Mac boleh kosong)"],
                ["buzz", "buzzExe", "Buzz executable (di Mac cukup Buzz.app)"],
                ["runtime", "skillRuntime", "Folder runtime (opsional)"],
                ["python", "skillPython", "Python venv (opsional)"],
                ["node", "skillNode", "Node executable (opsional)"],
              ] as const
            ).map(([kind, key, label]) => (
              <label key={kind}>
                {label}
                <input
                  value={p[key]}
                  onChange={(e) => field(key, e.target.value)}
                />
                <button onClick={() => void run(() => pick(kind, key))}>
                  Pilih
                </button>
              </label>
            ))}
            <p>
              Buzz untuk file audio/video. Meetily Pro dinonaktifkan; versi
              gratis bisa lewat ekspor transkrip lalu skill dokumen. ABUD tidak
              memulai rekaman rapat.
            </p>
          </section>
          <section className="fields workspace-skill-card" hidden={category!=="voice"}>
            <h4><Mic size={20}/> Wake word lokal</h4>
            <p>
              Model bawaan: “Hey Jarvis”. “Hey ABUD” memerlukan model ONNX yang
              dilatih tersendiri. Mikrofon default Windows dipakai saat
              menunggu.
            </p>
            <label>
              Model ONNX opsional
              <input
                value={p.wakeModel}
                onChange={(e) => field("wakeModel", e.target.value)}
              />
              <button onClick={() => void run(() => pick("wake", "wakeModel"))}>
                Pilih model
              </button>
            </label>
            <p>
              {status?.wakeActive
                ? "Sedang menunggu pemicu"
                : status?.wakeFound
                  ? "Model ditemukan"
                  : "Model belum ditemukan"}
            </p>
            <button
              onClick={() =>
                void run(async () => {
                  await save();
                  onNotice(await api.call<string>("wakeStart"));
                })
              }
            >
              Simpan & tunggu wake word
            </button>
            <button
              onClick={() =>
                void run(async () => {
                  await api.call("wakeStop");
                })
              }
            >
              Berhenti menunggu
            </button>
            <p>
              Sekali aktif per sesi: setelah terpicu, ABUD masuk percakapan
              hands-free. Tekan Stop untuk berhenti. Aktifkan kembali dari sini
              jika ingin menunggu pemicu lagi.
            </p>
          </section>
        </div>
      </fieldset>
    </section>
  );
}

type AccessState = { enabled: boolean; grantedAt?: string; roots: string[]; text: string };
/** Full device access: granted only through the native confirmation in the main process, revocable here. */
function DeviceAccessCard({ api, onNotice }: { api: API; onNotice: (m: string) => void }) {
  const [state, setState] = useState<AccessState>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { void api.call<AccessState>("deviceAccessStatus").then(setState).catch(() => undefined); }, [api]);
  const act = async (channel: "deviceAccessGrant" | "deviceAccessRevoke") => {
    setBusy(true);
    try { const next = await api.call<AccessState>(channel); setState(next); onNotice(next.text); }
    catch (e) { onNotice(e instanceof Error ? e.message : "Gagal"); }
    finally { setBusy(false); }
  };
  return (
    <div className="device-access" aria-live="polite">
      <strong>Akses penuh perangkat: {state?.enabled ? "aktif" : "mati"}</strong>
      <small>
        {state?.enabled
          ? `ABUD boleh membaca dan membuka file di ${state.roots.join(", ")}, dan membuka aplikasi yang terinstal. Folder sistem, AppData, data ABUD, dan file mirip kunci tetap dikunci.`
          : "Saat mati, ABUD hanya membaca folder yang kamu tambahkan di atas. Saat aktif, ABUD bisa mencari semua file (termasuk isi PDF dan Word) dan membuka aplikasi apa pun yang terinstal."}
      </small>
      {state?.enabled
        ? <button type="button" disabled={busy} onClick={() => void act("deviceAccessRevoke")}>Cabut akses penuh</button>
        : <button type="button" disabled={busy} onClick={() => void act("deviceAccessGrant")}>Izinkan akses penuh…</button>}
    </div>
  );
}
