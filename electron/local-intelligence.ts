// Independent implementation inspired by OpenJarvis' complexity routing and model catalog.
const G=2**30;
export type InstalledModel={name:string;size:number;parameters:number|null};
export function installedModels(rows:unknown):InstalledModel[]{
 if(!Array.isArray(rows))return [];
 return rows.slice(0,500).flatMap(r=>{
  if(!r||typeof r!=='object'||typeof r.name!=='string'||!r.name.trim()||r.name.length>150||/(?:cloud|https?:|\/\/)/i.test(r.name)||r.remote_model||r.remote_host||typeof r.digest!=='string'||!/^[a-f0-9]{64}$/i.test(r.digest.replace(/^sha256:/,''))||typeof r.size!=='number'||!Number.isFinite(r.size)||r.size<=0)return [];
  const raw=String(r.details?.parameter_size??'');const m=raw.match(/^(\d+(?:\.\d+)?)\s*([BM])$/i);
  const parameters=m?Number(m[1])/(m[2].toUpperCase()==='M'?1000:1):null;
  return [{name:r.name,size:r.size,parameters}];
 });
}
export async function listInstalled(signal:AbortSignal,transport:typeof fetch=fetch):Promise<InstalledModel[]>{
 signal.throwIfAborted();const r=await transport('http://127.0.0.1:11434/api/tags',{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])});
 if(!r.ok){await r.body?.cancel();throw Error('Ollama lokal tidak tersedia.');}
 const d=await r.json();signal.throwIfAborted();if(!Array.isArray(d?.models))throw Error("Respons Ollama tidak valid.");return installedModels(d.models);
}
export async function requireInstalled(name:string,signal:AbortSignal,transport:typeof fetch=fetch){
 if(!(await listInstalled(signal,transport)).some(m=>m.name===name))throw Error('Model belum terverifikasi sebagai model lokal yang sudah diunduh. Periksa Ollama dan pilih nama dari ollama list.');
}
export function complexity(text:string){
 const work=/\b(?:analisis|analisa|hitung|buat|bikin|susun|kode|coding|file|dokumen|excel|riset|bandingkan|jelaskan|buka|kerjakan|lanjut|review|plan|write|calculate|analy[sz]e|create|compare|debug|fix|implement|perbaiki|ringkas|rangkum|terjemah\w*|cari|research|kenapa|mengapa|bagaimana)\b/i.test(text);
 const code=/```|\b(?:function|class|def|SELECT|npm|python|javascript|typescript|error|exception)\b/i.test(text);
 return text.length>900||code?'heavy':work||text.length>100?'work':'light';
}
export function modelFits(m:InstalledModel,freeBytes:number){
 // Conservative system RAM estimate, not a GPU placement guarantee. Reserve OS + KV/cache overhead.
 return Number.isFinite(freeBytes)&&freeBytes>=Math.max(4*G, m.size*1.35+2*G);
}
export function selectInstalled(models:InstalledModel[],configured:string,text:string,freeBytes:number){
 const eligible=models.filter(m=>!/(?:embed|rerank|whisper|tts|nomic|bge-|vision|llava|qwen2\.5vl|qwen2-vl|moondream|minicpm-v)/i.test(m.name)&&modelFits(m,freeBytes));
 if(configured)return eligible.find(m=>modelNameMatches(m.name,configured)); // explicit preference never silently swapped
 const known=eligible.filter(m=>/(?:qwen|llama|mistral|gemma|phi-|gpt-oss|deepseek|granite|smollm)/i.test(m.name)&&(m.parameters===null?m.size<=5.5*G:m.parameters<=8)); // automatic mode stays conservative for desktop latency
 const rank=(m:InstalledModel)=>m.parameters??m.size/G;
 const tier=complexity(text);return known.sort((a,b)=>(tier==='light'?rank(a)-rank(b):rank(b)-rank(a))||a.name.localeCompare(b.name))[0];
}
export function tokenBudget(text:string,freeBytes:number){const t=complexity(text);return freeBytes<4*G?1024:Math.min(freeBytes<8*G?2048:4096,t==='light'?768:t==='work'?2048:4096);}

// Ollama uses :latest when the tag is omitted. Keep the actual installed name for requests.
export function modelNameMatches(installed:string,configured:string){
 const normalize=(name:string)=>{const n=name.trim().toLowerCase();return n.includes(':')?n:n+':latest';};
 return normalize(installed)===normalize(configured);
}
export function modelSelectionError(models:InstalledModel[],configured:string,freeBytes:number){
 if(!models.length)return 'Belum ada model Ollama lokal yang terverifikasi. Gunakan Siapkan AI lokal untuk mengunduh model.';
 if(configured){const selected=models.find(m=>modelNameMatches(m.name,configured));
  if(!selected)return `Model pilihan ${configured} tidak ditemukan. Model lokal: ${models.slice(0,6).map(m=>m.name).join(', ')}. Gunakan Siapkan AI lokal untuk beralih ke otomatis.`;
  if(!modelFits(selected,freeBytes))return `RAM bebas belum cukup untuk ${selected.name} (${(freeBytes/G).toFixed(1)} GiB tersedia). Tutup aplikasi berat atau pilih model lebih kecil.`;
  return 'Model pilihan bukan model chat yang didukung. Gunakan Siapkan AI lokal.';
 }
 return `Tidak ada model chat otomatis yang sesuai (${(freeBytes/G).toFixed(1)} GiB RAM bebas). Model lokal: ${models.slice(0,6).map(m=>m.name).join(', ')}. Gunakan Siapkan AI lokal.`;
}
