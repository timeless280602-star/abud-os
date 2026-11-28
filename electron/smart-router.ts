import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { taskModel } from './model-setup';
import { type Provider, type RouteConfig } from './provider-router';
export type LocalProvider = 'jan' | 'ollama';
export type ReadyLocal = {provider:LocalProvider;port:number;model:string};
export const localName=(s:string)=>s.length<=150&&!/(?:cloud|embed|rerank|whisper|tts|nomic|bge-|vision|llava)/i.test(s);
const knownChat=(s:string)=>localName(s)&&/(?:qwen|llama|mistral|gemma|phi-|gpt-oss|deepseek|granite|smollm)/i.test(s)&&!/(?:70b|72b|120b|235b|405b|671b)/i.test(s);
export function pickModel(names:string[], configured:string){
 if(configured&&localName(configured)&&names.includes(configured))return configured;
 return names.filter(knownChat).sort((a,b)=>score(b)-score(a)||a.localeCompare(b))[0]??'';
}
function score(s:string){return /(?:^|[:_-])(?:3|4|7|8)b(?:$|[-_])/i.test(s)?2:0;}
export async function discoverLocal(p:RouteConfig,janKey:string,signal:AbortSignal,transport:typeof fetch=fetch,task?:{text:string;freeBytes:number}):Promise<ReadyLocal[]> {
 const endpoints:ReadyLocal[]=[{provider:'jan',port:p.janPort,model:p.janModel},{provider:'ollama',port:11434,model:p.ollamaModel}];
 const results=await Promise.all(endpoints.map(async (e):Promise<ReadyLocal|null>=>{
  try {const response=await transport(`http://127.0.0.1:${e.port}${e.provider==='jan'?'/v1/models':'/api/tags'}`,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(1800)]),headers:e.provider==='jan'&&janKey?{Authorization:`Bearer ${janKey}`}:{}});
   if(!response.ok){await response.body?.cancel();return null;}
   const data=await response.json();const rows=e.provider==='jan'?data.data:data.models;
   const names:string[]=Array.isArray(rows)?rows.slice(0,500).filter((r:{remote_model?:unknown;remote_host?:unknown}|null)=>r&&!r.remote_model&&!r.remote_host).map((r: {id?:unknown;name?:unknown})=>e.provider==='jan'?r?.id:r?.name).filter((n:unknown):n is string=>typeof n==='string'):[];
   const model=e.provider==='ollama'&&task&&!(e.model&&localName(e.model)&&names.includes(e.model))?(taskModel(names,task.text,task.freeBytes)||pickModel(names,e.model)):pickModel(names,e.model);return model?{...e,model}:null;
  }catch{return null;}
 }));
 signal.throwIfAborted();return results.filter((e):e is ReadyLocal=>e!==null).sort((a,b)=>Number(b.provider===p.localBackend)-Number(a.provider===p.localBackend));
}
export function smartChoices(p:RouteConfig,keys:{groq:boolean;gemini:boolean},ready:ReadyLocal[],cooling:boolean):Provider[]{
 const locals=ready.map(r=>r.provider);const groq:Provider[]=keys.groq&&!cooling?['groq']:[];
 if(p.chatProvider==='jan')return locals;
 if(p.chatProvider==='auto')return [...locals,...(p.cloudFallback?groq:[])];
 if(p.chatProvider==='gemini')return [...(keys.gemini&&p.geminiModel?['gemini' as const]:[]),...(p.localFallback?locals:[])];
 // Existing Groq permission is preserved; localFallback enables automatic local-first.
 return [...(p.localFallback?locals:[]),...groq];
}
export class GroqCooldown {
 private until=0;
 constructor(private file:string,private clock=Date.now){if(existsSync(file))try{const n=JSON.parse(readFileSync(file,'utf8')).until;if(Number.isFinite(n)&&n>0)this.until=n;}catch{/* invalid state does not crash application */}}
 remaining(){return Math.max(0,this.until-this.clock());}
 cooling(){return this.remaining()>0;}
 record(ms:number){this.until=Math.max(this.until,this.clock()+Math.max(1000,Number.isFinite(ms)?ms:60000));try{writeFileSync(this.file+'.tmp',JSON.stringify({until:this.until}),{mode:0o600});renameSync(this.file+'.tmp',this.file);}catch(e){console.error('Groq cooldown persistence failed',e instanceof Error?e.message:'unknown');}}
 message(){return `Groq sedang cooldown (${Math.ceil(this.remaining()/1000)} detik tersisa). Tidak ada jawaban dari AI lokal. ABUD tidak mengirim ulang ke Groq selama cooldown.`;}
}
