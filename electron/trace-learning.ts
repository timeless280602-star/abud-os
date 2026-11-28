// Independent trace-driven routing inspired by OpenJarvis (Apache-2.0).
// No prompt, response, tool arguments, credentials, or user identity are recorded.
import { complexity, type InstalledModel } from './local-intelligence';
import { gpuModelPlan, type GpuSnapshot } from './resource';
type TraceActivity={label:string;at:string;detail:string};
export const TRACE_LABEL='AI Trace';
type Plan=NonNullable<ReturnType<typeof gpuModelPlan>>;
type Tier=ReturnType<typeof complexity>;
export type InferenceTrace={provider:'ollama'|'groq';model:string;tier:Tier;ms:number;mode:Plan['mode']|'cloud';budget:number;tools:number;outcome:'complete'|'incomplete'|'failed'|'cancelled'};
export function traceDetail(t:InferenceTrace){return JSON.stringify(t);}
function traces(activity:TraceActivity[],now:number):InferenceTrace[]{
 return activity.slice(0,200).flatMap(a=>{
  if(a.label!==TRACE_LABEL||!Number.isFinite(Date.parse(a.at))||Date.parse(a.at)>now||now-Date.parse(a.at)>7*86400000)return [];
  try{
   const t=JSON.parse(a.detail);
   if(t?.provider!=='ollama'||t.tier!=='light'||typeof t.model!=='string'||t.model.length>150||!Number.isFinite(t.ms)||t.ms<0||t.ms>600000||t.tools!==0||!['complete','incomplete','failed'].includes(t.outcome))return [];
   return [t as InferenceTrace];
  }catch{return [];}
 });
}
function stats(rows:InferenceTrace[],p:Plan){
 const recent=rows.filter(t=>t.model===p.model.name&&t.mode===p.mode&&t.budget===p.maxTokens).slice(0,12);
 if(recent.length<4)return;
 const durations=recent.filter(t=>t.outcome==='complete').map(t=>t.ms).sort((a,b)=>a-b);
 return {rate:durations.length/recent.length,median:durations.length?durations[Math.floor(durations.length/2)]:Infinity};
}
export function learnedPlan(models:InstalledModel[],configured:string,text:string,freeBytes:number,gpu:GpuSnapshot,activity:TraceActivity[],now=Date.now()):{plan:Plan|undefined;learned:boolean}{
 const base=gpuModelPlan(models,configured,text,freeBytes,gpu);
 if(!base||configured||complexity(text)!=='light'||base.model.parameters===null)return {plan:base,learned:false};
 const evidence=traces(activity,now),baseline=stats(evidence,base);
 if(!baseline)return {plan:base,learned:false};
 // Only comparable light-chat models; never bypass the existing automatic allowlist,
 // memory/VRAM checks, manual model selection, or cloud consent. No exploratory calls.
 let best=base,bestStats=baseline;
 for(const m of models){
  if(m.name===base.model.name||m.parameters===null||m.parameters<base.model.parameters*0.8||m.parameters>base.model.parameters*1.25)continue;
  const p=gpuModelPlan([m],'',text,freeBytes,gpu);
  if(!p||p.mode!==base.mode||p.maxTokens!==base.maxTokens)continue;
  const s=stats(evidence,p);if(!s||s.rate<0.75)continue;
  // Require meaningful reliability improvement or a 25% faster median at equal reliability.
  if(s.rate>=bestStats.rate+0.25||(s.rate>=bestStats.rate&&s.median<bestStats.median*0.75)) {best=p;bestStats=s;}
 }
 return {plan:best,learned:best.model.name!==base.model.name};
}
