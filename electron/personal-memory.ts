import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { sensitiveClipboard } from './clipboard-intelligence';
export type PreferenceMemory={key:string;value:string;updated:string};
export type MemoryVault={available:()=>boolean;encrypt:(s:string)=>Buffer;decrypt:(b:Buffer)=>string};
export type MemoryCommand={kind:'help'|'invalid'|'list'|'clear'}|{kind:'set';key:string;value:string}|{kind:'get'|'forget';key:string};
export const memoryHelp='/memory set topik | nilai\n/memory get topik\n/memory list\n/memory forget topik\n/memory clear\nGunakan teks desktop. Jangan simpan password, token, atau data rahasia.';
export function memoryCommand(raw:string):MemoryCommand|undefined {
 const t=raw.trim().replace(/^(?:abud|bud)[,\s]+/i,'');
 if(!/^\/memory(?:\s|$)/i.test(t))return undefined;
 const rest=t.slice(7).trim();if(!rest||/^help$/i.test(rest))return {kind:'help'};
 if(/^list$/i.test(rest))return {kind:'list'};if(/^clear$/i.test(rest))return {kind:'clear'};
 const set=/^set\s+([^|]+)\|([^|]+)$/i.exec(rest);if(set)return {kind:'set',key:set[1].trim(),value:set[2].trim()};
 const get=/^(get|forget)\s+(.+)$/i.exec(rest);if(get)return {kind:get[1].toLowerCase()==='get'?'get':'forget',key:get[2].trim()};
 return {kind:'invalid'};
}
const normalize=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export function memoryKey(raw:string){const key=normalize(raw);if(key.length<2||key.length>48||!/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(key)||/password|passwd|kata sandi|api[ _-]?key|token|secret|otp|\bpin\b|kredensial/i.test(key))throw Error('Topik memori tidak valid atau sensitif.');return key;}
export function memoryValue(raw:string){const v=raw.trim();if(!v||v.length>240||/[\p{Cc}\p{Cf}]/u.test(v)||sensitiveClipboard(v))throw Error('Nilai memori kosong, terlalu panjang, atau diduga sensitif.');return v;}
const MAX=50,MAX_FILE=256*1024;
export class PersonalMemory {
 constructor(private file:string,private vault:MemoryVault,private clock=()=>new Date()){}
 list():PreferenceMemory[]{
  if(!this.vault.available())throw Error('Enkripsi OS tidak tersedia. Memori preferensi tidak dapat diakses.');
  if(!existsSync(this.file))return [];
  try{
   if(statSync(this.file).size>MAX_FILE)throw Error();
   const raw:unknown=JSON.parse(this.vault.decrypt(readFileSync(this.file)));
   if(!raw||typeof raw!=='object'||!('version' in raw)||raw.version!==1||!('items' in raw)||!Array.isArray(raw.items)||raw.items.length>MAX)throw Error();
   const seen=new Set<string>();const rows:PreferenceMemory[]=[];
   for(const item of raw.items){if(!item||typeof item.key!=='string'||typeof item.value!=='string'||typeof item.updated!=='string'||!Number.isFinite(Date.parse(item.updated)))throw Error();const key=memoryKey(item.key),value=memoryValue(item.value);if(key!==item.key||value!==item.value||seen.has(key))throw Error();seen.add(key);rows.push({key,value,updated:item.updated});}
   return rows;
  }catch{throw Error('Vault memori tidak dapat dibaca. File asli tidak ditimpa.');}
 }
 private save(items:PreferenceMemory[]){
  if(!this.vault.available())throw Error('Enkripsi OS tidak tersedia.');
  const data=this.vault.encrypt(JSON.stringify({version:1,items}));if(data.length>MAX_FILE)throw Error('Vault memori terlalu besar.');
  const tmp=this.file+'.'+randomUUID()+'.tmp';try{writeFileSync(tmp,data,{mode:0o600,flag:'wx'});renameSync(tmp,this.file);}finally{rmSync(tmp,{force:true});}
 }
 get(raw:string){const key=memoryKey(raw);return this.list().find(x=>x.key===key);}
 set(raw:string,value:string){const key=memoryKey(raw),v=memoryValue(value),items=this.list(),old=items.find(x=>x.key===key);if(old?.value===v)return false;if(!old&&items.length>=MAX)throw Error('Memori penuh (50 topik). Hapus topik yang tidak diperlukan.');this.save([{key,value:v,updated:this.clock().toISOString()},...items.filter(x=>x.key!==key)]);return true;}
 forget(raw:string){const key=memoryKey(raw),items=this.list(),next=items.filter(x=>x.key!==key);if(next.length===items.length)return false;this.save(next);return true;}
 clear(){const items=this.list();if(items.length)this.save([]);return items.length;}
}
const words=(s:string)=>new Set(normalize(s).match(/[\p{L}\p{N}]{2,}/gu)??[]);
const stop=new Set(['yang','dan','atau','untuk','dengan','ini','itu','gw','gue','lu','lo','saya','aku','kamu','the','and','for','apa','bisa','tolong','bud','abud']);
export function preferenceContext(items:PreferenceMemory[],query:string,budget=1100){
 const q=words(query.slice(0,3000));for(const x of stop)q.delete(x);
 const ranked=items.map(item=>({item,score:[...words(item.key)].filter(x=>q.has(x)).length*3+[...words(item.value)].filter(x=>q.has(x)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.item.updated.localeCompare(a.item.updated));
 const result:{key:string;value:string}[]=[];for(const {item} of ranked.slice(0,4)){const row={key:item.key,value:item.value};if(JSON.stringify([...result,row]).length<=budget)result.push(row);}
 return JSON.stringify(result);
}
