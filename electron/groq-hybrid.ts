import { GroqCooldown } from './smart-router';
import { completion, ProviderError, type WireMessage } from './providers';
import { complexity } from './local-intelligence';
import { sensitiveClipboard } from './clipboard-intelligence';
export const GROQ_MODEL='openai/gpt-oss-20b';
// No tool output, cross-session memory, or local inventory is sent to Groq.
// Explicit local requests and known computer/file operations stay on Ollama.
export function cloudEligible(enabled:boolean,remote:boolean,recall:boolean,text:string){
 return enabled&&!remote&&!recall&&!sensitiveClipboard(text)&&!/\b(?:offline|privat|private|lokal|local|file|folder|berkas|dokumen|layar|screen|screenshot|desktop|klik|click|buka|open|jalankan|launch|ketik|type|ingatkan|reminder|alarm|timer|jadwal|calendar|cuaca|weather|cari|search|browser|website|youtube|riset|research|telusuri|menelusuri|carikan|cariin|nyari|memori|memory|catatan|notes|hapus|delete|pindah|rename|password|apikey|api key|kredensial)\b/i.test(text);
}
// Only retain the contiguous portion explicitly sent on previous successful Groq turns.
// Older/local turns (including untagged legacy history) never enter the cloud prefix.
export function cloudHistory<T extends {cloudChat?:boolean;cloudPublicContext?:boolean;cloudTopicStart?:boolean}>(messages:T[]):T[]{
 if(!messages.length)return [];
 let start=messages.length-1;
 while(start>0&&messages[start].cloudTopicStart!==true&&messages[start-1].cloudChat===true&&!messages[start-1].cloudPublicContext)start--;
 return messages.slice(start);
}
export function cloudOutputBudget(text:string){const tier=complexity(text);return tier==='light'?768:tier==='work'?1024:1536;}
// Only clearly conversational utterances bypass the delegation tool. No broad
// keyword shortcut that could hide a real action appended to a greeting.
export function plainChat(text:string){
 const t=text.toLowerCase().replace(/[.,!?;:]+/g,' ').replace(/\s+/g,' ').trim();
 return /^(?:(?:halo|hallo|hai|hey|hi|hello|yo|hei)(?: (?:abud|bro|bang|bos))?|(?:abud )?(?:(?:apa|gimana|bagaimana) kabar(?: (?:lu|lo|kamu|abud))?|(?:lu|lo|kamu) (?:siapa|gimana kabarnya|apa kabar|lagi apa)|(?:selamat (?:pagi|siang|sore|malam))|(?:terima kasih|makasih|thanks)(?: abud)?|(?:tes|test)(?: suara| abud)?|apa kabarmu|how are you|siapa kamu|siapa lu|siapa lo))$/.test(t);
}
const localTool={type:'function',function:{name:'local_task',description:'Use when the user requests any actual action, local files, device state, current facts requiring retrieval, or data you cannot access. This delegates to the local assistant; never invent results.',parameters:{type:'object',properties:{},additionalProperties:false}}};
function count(h:Headers,name:string){const raw=h.get(name);if(raw===null||!/^\d+$/.test(raw))return undefined;const n=Number(raw);return Number.isSafeInteger(n)?n:undefined;}
export function resetMs(value:string|null){
 if(!value)return undefined;
 // Groq uses duration strings such as 2m59.56s or 7.66s.
 const m=/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(value);
 if(!m||!m.slice(1).some(Boolean))return undefined;
 const ms=(Number(m[1]??0)*3600+Number(m[2]??0)*60+Number(m[3]??0))*1000;
 return Number.isFinite(ms)?Math.max(1000,Math.ceil(ms)):undefined;
}
/** Owner-run OpenAI-compatible endpoint (9Router) tried before Groq; any failure falls back to Groq. */
export interface RouterTarget { endpoint:string; model:string; key:string }
export type CloudProvider='groq'|'router';
export class GroqHybrid {
 /** Set by main when 9Router is enabled and configured; read on every call so Settings apply at once. */
 primary?:()=>RouterTarget|undefined;
 routerCooldown?:GroqCooldown;
 private routerFailure(e:unknown,signal:AbortSignal,timeout:AbortSignal){
  if(signal.aborted)signal.throwIfAborted();
  const cd=this.routerCooldown;
  if(timeout.aborted){cd?.record(15000);return '9Router melewati batas waktu';}
  if(e instanceof ProviderError){if(e.status===429)cd?.record(e.retryAfterMs);else if([401,402,403,404].includes(e.status))cd?.record(300000);else if(e.status>=500)cd?.record(30000);/* 400/422: this request only (e.g. a combo model without tool support) */return `9Router HTTP ${e.status}`;}
  cd?.record(30000);return '9Router tidak bisa dihubungi';
 }
 /** One buffered call to 9Router. Returns the result, or why it was skipped or failed (never throws unless the user cancelled). */
 private async viaRouter(messages:WireMessage[],tools:unknown[],maxTokens:number,signal:AbortSignal,ms:number):Promise<{result?:Awaited<ReturnType<typeof completion>>;reason:string}>{
  const target=this.primary?.();if(!target)return {reason:''};
  if(this.routerCooldown?.cooling())return {reason:`9Router jeda ${Math.ceil(this.routerCooldown.remaining()/1000)} detik`};
  const timeout=AbortSignal.timeout(ms);
  try{const result=await completion(target.key,target.model,messages,tools,AbortSignal.any([signal,timeout]),()=>{},undefined,{maxTokens,endpoint:target.endpoint,onHeaders:()=>{},onUsage:()=>{}});signal.throwIfAborted();return {result,reason:''};}
  catch(e){return {reason:this.routerFailure(e,signal,timeout)};}
 }
 private tokens?:{remaining:number;until:number};
 private requests?:{remaining:number;until:number};
 // A provider deadline is not a user cancellation. Back off before another
 // classifier/dialogue request; explicit cancellation must not poison quota.
 private failure(e:unknown,signal:AbortSignal){
  if(signal.aborted){if(signal.reason?.name!=="TimeoutError")signal.throwIfAborted();this.cooldown.record(15000);return 'Groq melewati batas waktu; coba lagi sebentar';}
  if(e instanceof ProviderError){if(e.status===429)this.cooldown.record(e.retryAfterMs);else if([401,402,403,404].includes(e.status))this.cooldown.record(300000);else if(e.status>=500)this.cooldown.record(30000);return `Groq HTTP ${e.status}`;}
  this.cooldown.record(30000);return 'Groq tidak tersedia';
 }
 constructor(private cooldown:GroqCooldown,private clock=Date.now){}
 /** F25: last free-tier headroom Groq reported, while it is still current. */
 quota(){const now=this.clock();const t=this.tokens&&this.tokens.until>now?this.tokens:undefined,r=this.requests&&this.requests.until>now?this.requests:undefined;if(!t&&!r)return undefined;return {...(t?{tokensRemaining:t.remaining}:{}),...(r?{requestsRemaining:r.remaining}:{}),resetsInMs:Math.max(0,Math.max(t?.until??0,r?.until??0)-now)};}
 observe(headers:Headers){
  const now=this.clock();
  const tokens=count(headers,'x-ratelimit-remaining-tokens'),requests=count(headers,'x-ratelimit-remaining-requests');
  if(tokens!==undefined)this.tokens={remaining:tokens,until:now+(resetMs(headers.get('x-ratelimit-reset-tokens'))??60000)};
  if(requests!==undefined)this.requests={remaining:requests,until:now+(resetMs(headers.get('x-ratelimit-reset-requests'))??60000)};
 }
 /** F25/D3-16-009: owner-set daily cap on Groq calls; returns a reason when reached. */
 dailyLimit?:()=>string;
 reason(estimated:number){
  const capped=this.dailyLimit?.();if(capped)return capped;
  if(this.cooldown.cooling())return `Groq cooldown ${Math.ceil(this.cooldown.remaining()/1000)} detik`;
  const now=this.clock();
  if(this.requests&&this.requests.until>now&&this.requests.remaining===0)return 'Kuota request Groq habis; menunggu reset';
  if(this.tokens&&this.tokens.until>now&&this.tokens.remaining<estimated)return 'Kuota token Groq belum cukup; menunggu reset';
  // Conservative initial cap, not a claim of exact token count or account limit.
  if(estimated>7400)return 'Konteks terlalu besar untuk anggaran Groq; gunakan lokal';
  return '';
 }
 async research(key:string,messages:WireMessage[],signal:AbortSignal,depth?:{depth:'quick'|'balanced'|'deep';groqEffort:'low'|'medium'|'high'}):Promise<{result?:Awaited<ReturnType<typeof completion>>;reason:string;provider?:CloudProvider}>{
  signal.throwIfAborted();
  const payload=JSON.stringify(messages);if(messages.length!==2||messages[0].role!=='system'||messages[1].role!=='user'||sensitiveClipboard(payload))return {reason:'Payload artikel publik ditolak'};
  const budget=depth?.depth==='deep'?2048:1536;
  const routed=await this.viaRouter(messages,[],budget,signal,25000);
  if(routed.result&&!routed.result.calls.length&&!routed.result.truncated&&routed.result.text.trim()){this.lastProvider='router';return {result:routed.result,reason:'',provider:'router'};}
  const via=routed.reason||(routed.result?'9Router mengirim jawaban tidak lengkap':'');
  if(!key)return {reason:(via?via+'; ':'')+'API key Groq belum tersedia'};
  const blocked=this.reason(Math.ceil(payload.length/3)+256+budget);if(blocked)return {reason:(via?via+'; ':'')+blocked};
  try{const result=await completion(key,GROQ_MODEL,messages,[],signal,()=>{},undefined,{maxTokens:budget,effort:depth?.groqEffort,onHeaders:h=>this.observe(h),onUsage:()=>{}});signal.throwIfAborted();if(result.calls.length||result.truncated||!result.text.trim())return {reason:'Respons analisis Groq tidak lengkap atau meminta tool'};this.lastProvider='groq';return {result,reason:'',provider:'groq'};}
  catch(e){return {reason:this.failure(e,signal)};}
 }
 async attempt(key:string,messages:WireMessage[],text:string,signal:AbortSignal,depth?:{cloudTokens:number;groqEffort:'low'|'medium'|'high'}):Promise<{text?:string;reason:string;usage?:string;provider?:CloudProvider}>{
  signal.throwIfAborted();
  // Guard the assembled payload too: cloud history or profile text can contain a secret.
  if(sensitiveClipboard(text)||messages.some(m=>sensitiveClipboard(m.content??'')||m.tool_calls?.some(c=>sensitiveClipboard(c.function.arguments))))return {reason:'Konteks diduga mengandung kredensial; hanya pemrosesan lokal'};
  const tools=plainChat(text)?[]:[localTool];
  const routed=await this.viaRouter(messages,tools,depth?.cloudTokens??cloudOutputBudget(text),signal,20000);
  if(routed.result){
   const r=routed.result;
   if(r.calls.length)return {reason:'9Router meminta kemampuan lokal untuk tugas ini'};
   if(!r.truncated&&r.text.trim()&&!r.text.trimStart().startsWith('ABUD_LOCAL_RESULT_V1')){this.lastProvider='router';return {text:r.text,reason:'',provider:'router'};}
  }
  const via=routed.reason||(routed.result?'9Router mengirim jawaban kosong atau terpotong':'');
  if(!key)return {reason:(via?via+'; ':'')+'API key Groq belum tersedia'};
  const estimate=Math.ceil(JSON.stringify([messages,tools]).length/3)+256;
  const maxTokens=depth?.cloudTokens??cloudOutputBudget(text);
  const blocked=this.reason(estimate+maxTokens);if(blocked)return {reason:(via?via+'; ':'')+blocked};
  let usage='';
  try{
   // Buffer this single turn: if a tool is requested or the response fails,
   // the local agent starts fresh; no partial reply or external action is replayed.
   const run=(budget:number)=>completion(key,GROQ_MODEL,messages,tools,signal,()=>{},undefined,{maxTokens:budget,effort:depth?.groqEffort,onHeaders:h=>this.observe(h),onUsage:u=>{usage=u;}});
   let result=await run(maxTokens);
   signal.throwIfAborted();
   if(result.calls.length)return {reason:'Groq meminta kemampuan lokal untuk tugas ini'};
   // At most one retry, only for clear small talk, only when quota permits.
   if(!tools.length&&(result.truncated||!result.text.trim())&&maxTokens<1536&&!this.reason(estimate+1536)){
    result=await run(1536);signal.throwIfAborted();
   }
   if(result.calls.length)return {reason:'Groq meminta kemampuan lokal untuk tugas ini'};
   if(result.truncated)return {reason:'Respons Groq mencapai batas token; Ollama diperlukan untuk melanjutkan'};
   if(!result.text.trim())return {reason:'Groq tidak mengirim teks jawaban'};
   if(result.text.trimStart().startsWith('ABUD_LOCAL_RESULT_V1'))return {reason:'Respons Groq memakai format hasil lokal yang dicadangkan'};
   this.lastProvider='groq';return {text:result.text,reason:'',usage,provider:'groq'};
  }catch(e){
   const why=this.failure(e,signal);return {reason:via?via+'; '+why:why};
  }
 }
 lastProvider?:CloudProvider;
}
