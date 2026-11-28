export type GpuInfo = {name:string;totalMiB:number;usedMiB:number;utilization:number|null};
export function parseNvidia(text:string):GpuInfo[]{
  return text.trim().split(/\r?\n/).flatMap(line=>{
    const parts=line.split(',').map(s=>s.trim());
    if(parts.length<4)return [];
    const [total,used,usage]=parts.slice(-3), name=parts.slice(0,-3).join(', ');
    const totalMiB=Number(total),usedMiB=Number(used),util=Number(usage);
    if(!name||!total||!used||!Number.isFinite(totalMiB)||!Number.isFinite(usedMiB)||totalMiB<=0||usedMiB<0||usedMiB>totalMiB)return [];
    return [{name,totalMiB,usedMiB,utilization:usage!==''&&Number.isFinite(util)&&util>=0&&util<=100?util:null}];
  }).slice(0,16);
}
export function resourceAdvice(freeGiB:number,gpus:GpuInfo[]):string[]{
  const tips:string[]=[];
  if(freeGiB<3)tips.push('RAM bebas rendah; hentikan pekerjaan berat lain sebelum menjalankan model lokal.');
  else if(freeGiB<8)tips.push('Gunakan model lokal kecil dan konteks pendek; hindari STT dan inferensi berat bersamaan.');
  else tips.push('RAM tersedia; tetap sesuaikan ukuran model dan konteks dengan kebutuhan.');
  if(!gpus.length)tips.push('VRAM NVIDIA tidak terukur; bukan berarti GPU tidak tersedia.');
  else if(Math.max(...gpus.map(g=>g.totalMiB-g.usedMiB))<2048)tips.push('VRAM bebas di bawah 2 GiB; pertimbangkan model kecil atau CPU.');
  else tips.push('VRAM terukur; kebutuhan model bergantung kuantisasi, konteks, dan offload.');
  return tips;
}

// GPU-aware advisory routing, independently implemented. Ollama owns actual placement.
import { selectInstalled, tokenBudget, type InstalledModel } from './local-intelligence';
const MiB=2**20;
export type ResidentModel={name:string;vramMiB:number};
export type GpuSnapshot={gpus:GpuInfo[];resident:ResidentModel[]};
export function parseResidentModels(data:unknown):ResidentModel[]{
 if(!data||typeof data!=='object'||!('models' in data)||!Array.isArray(data.models))return [];
 return data.models.slice(0,100).flatMap(r=>{
  if(!r||typeof r.name!=='string'||typeof r.size_vram!=='number'||!Number.isFinite(r.size_vram)||r.size_vram<0||/(?:cloud|https?:|\/\/)/i.test(r.name))return [];
  return [{name:r.name,vramMiB:r.size_vram/MiB}];
 });
}
export async function residentModels(signal:AbortSignal,transport:typeof fetch=fetch):Promise<ResidentModel[]>{
 signal.throwIfAborted();
 try{
  const r=await transport('http://127.0.0.1:11434/api/ps',{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(1500)])});
  if(!r.ok){await r.body?.cancel();return [];}
  const rows=parseResidentModels(await r.json());signal.throwIfAborted();return rows;
 }catch{signal.throwIfAborted();return [];}
}
function headroom(model:InstalledModel,s:GpuSnapshot):number{
 // On multiple GPUs we cannot attribute a resident model to a particular card.
 return Math.max(0,...s.gpus.map(g=>Math.max(0,g.totalMiB-g.usedMiB)+(s.gpus.length===1?Math.min(g.usedMiB,s.resident.find(r=>r.name===model.name)?.vramMiB??0):0)));
}
function requiredMiB(model:InstalledModel){return model.size/MiB*1.15+768;}
export function gpuModelPlan(models:InstalledModel[],configured:string,text:string,freeBytes:number,s:GpuSnapshot){
 const preferred=selectInstalled(models,configured,text,freeBytes);
 if(!preferred)return undefined;
 const budget=tokenBudget(text,freeBytes);
 if(!s.gpus.length)return {model:preferred,maxTokens:budget,mode:'ram-only' as const};
 const fits=(m:InstalledModel)=>headroom(m,s)>=requiredMiB(m);
 // Manual choices are not replaced. In automatic mode prioritize estimated GPU fit,
 // and prefer smaller models if GPU is busy. No model unloading or forced CPU/GPU offload.
 const busy=s.gpus.every(g=>g.utilization!==null&&g.utilization>=80);
 const automatic=selectInstalled(models.filter(fits),'',busy?'halo':text,freeBytes);
 const model=configured?preferred:automatic??selectInstalled(models,'','halo',freeBytes)??preferred;
 const mode=fits(model)?'gpu-fit-estimate' as const:'ram-fallback' as const;
 const spare=headroom(model,s)-requiredMiB(model);
 return {model,maxTokens:Math.min(budget,mode==='ram-fallback'||busy?1024:spare<1024?2048:4096),mode};
}
