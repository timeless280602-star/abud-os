import { readFileSync, writeFileSync, renameSync, existsSync, lstatSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
export type Reminder={id:string; title:string; due:number; fired:boolean};
const MAX_REMINDERS=300;
const MAX_BYTES=1024*1024;
function loadReminders(file:string):Reminder[]{
 const stat=lstatSync(file);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX_BYTES)throw Error('Data reminder rusak atau terlalu besar.');
 const data:unknown=JSON.parse(readFileSync(file,'utf8'));
 if(!Array.isArray(data)||data.length>MAX_REMINDERS)throw Error('Data reminder rusak.');
 const ids=new Set<string>();
 return data.map((x:unknown)=>{
  if(!x||typeof x!=='object')throw Error('Data reminder rusak.');
  const {id,title,due,fired}=x as Reminder;
  if(typeof id!=='string'||!id||id.length>128||ids.has(id)||typeof title!=='string'||!title.trim()||title.length>160||typeof due!=='number'||!Number.isFinite(due)||typeof fired!=='boolean')throw Error('Data reminder rusak.');
  ids.add(id);return {id,title,due,fired};
 });
}
export class LocalScheduler {
 private items:Reminder[]=[];
 constructor(private file:string,private notify:(item:Reminder)=>void,private clock=Date.now){if(existsSync(file))this.items=loadReminders(file);}
 private commit(next:Reminder[]){writeFileSync(this.file+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(this.file+'.tmp',this.file);this.items=next;}
 list(){return this.items.map(x=>({...x})).sort((a,b)=>a.due-b.due);}
 add(title:string,due:number){if(typeof title!=='string'||!title.trim()||title.length>160||!Number.isFinite(due)||due<=this.clock())throw Error('Jadwal harus di masa depan dan memiliki judul.');const next=this.items.filter(x=>!x.fired||x.due>this.clock()-7*86400000);if(next.length>=MAX_REMINDERS)throw Error('Batas reminder tercapai.');const item={id:randomUUID(),title,due,fired:false};this.commit([...next,item]);return {...item};}
 undoCreated(expected:Reminder){const item=this.items.find(x=>x.id===expected.id);if(!item||item.fired||item.due<=this.clock()||item.due!==expected.due||item.title!==expected.title)return false;this.commit(this.items.filter(x=>x.id!==item.id));return true;}
 cancel(id:string){const next=this.items.filter(x=>x.id!==id);if(next.length!==this.items.length)this.commit(next);}
 tick(){const due=this.items.filter(x=>!x.fired&&x.due<=this.clock());for(const candidate of due){const item=this.items.find(x=>x.id===candidate.id);if(!item||item.fired||item.due>this.clock())continue;const fired={...item,fired:true};this.commit(this.items.map(x=>x.id===item.id?fired:x));this.notify({...fired});}}
}
