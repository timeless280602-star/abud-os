import type { Conversation } from '../shared/contracts';
import { relevantHistory } from './intelligence';
export type Recall = ReturnType<typeof relevantHistory>[number];
export function cosine(a:number[],b:number[]):number {
 if(!a.length||a.length!==b.length||a.some(x=>!Number.isFinite(x))||b.some(x=>!Number.isFinite(x)))return -1;
 let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
 const d=Math.sqrt(aa)*Math.sqrt(bb);return d>0&&Number.isFinite(d)?dot/d:-1;
}
// Bounded, in-memory retrieval. No persistent index or external service; optional Ollama embedding model.
export async function semanticRecall(conversations:Conversation[],query:string,model:string,signal:AbortSignal,transport:typeof fetch=fetch):Promise<{items:Recall[];mode:'semantic'|'keyword'|'hybrid'}>{
 signal.throwIfAborted();const lexical=relevantHistory(conversations,query);const fallback=()=>({items:lexical,mode:'keyword' as const});
 if(!model||!query.trim()||/(?:^|[-:])cloud(?:$|[-:])/i.test(model))return fallback();
 // Retain recent candidate messages across up to 12 conversations and include keyword candidates from older sessions.
 const recent=[...conversations].sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,12).flatMap(c=>c.messages.slice(-3).map(m=>({title:c.title,at:m.at,role:m.role,text:m.content.slice(0,700),score:0}))).filter(m=>m.text.trim());
 const byKey=new Map<string,Recall>();for(const m of [...lexical,...recent]){const key=JSON.stringify([m.title,m.at,m.role,m.text]);if(!byKey.has(key))byKey.set(key,m);}
 const candidates=[...byKey.values()].slice(0,24);if(!candidates.length)return fallback();
 try{
  const r=await transport('http://127.0.0.1:11434/api/embed',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,input:[query.slice(0,1000),...candidates.map(m=>m.title.slice(0,100)+'\n'+m.text)],truncate:true,keep_alive:0}),signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])});
  if(!r.ok)throw Error('Embedding unavailable');const data=await r.json() as {embeddings?:unknown};
  const vec=data.embeddings;if(!Array.isArray(vec)||vec.length!==candidates.length+1||!vec.every(v=>Array.isArray(v)&&v.length>0&&v.length===vec[0].length&&v.length<=8192&&v.every(x=>typeof x==='number'&&Number.isFinite(x))))throw Error('Invalid embedding');
  const ranked=candidates.map((m,i)=>({...m,score:cosine(vec[0],vec[i+1])})).filter(m=>m.score>=0.35).sort((a,b)=>b.score-a.score||b.at.localeCompare(a.at)).slice(0,6);
  if(!lexical.length)return {items:ranked,mode:'semantic'};
  if(!ranked.length)return fallback();
  // Reciprocal rank fusion avoids comparing cosine scores directly with BM25.
  const fused=new Map<string,Recall>();
  for(const list of [lexical,ranked])list.forEach((m,i)=>{const k=JSON.stringify([m.title,m.at,m.role,m.text]);fused.set(k,{...m,score:(fused.get(k)?.score??0)+1/(60+i+1)});});
  return {items:[...fused.values()].sort((a,b)=>b.score-a.score||b.at.localeCompare(a.at)).slice(0,6),mode:'hybrid'};
 }catch(e){signal.throwIfAborted();return fallback();}
}

// Keep complete JSON entries, never truncate a JSON string midway.
export function recallPayload(items:Recall[],budget=2600):string {
 const result:Recall[]=[];for(const m of items){const next=[...result,m];if(JSON.stringify(next).length<=budget)result.push(m);}return JSON.stringify(result);
}
