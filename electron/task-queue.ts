import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

export type TaskKind = 'reminder' | 'resource' | 'dataset' | 'ai' | 'briefing' | 'research';
export type TaskStatus = 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'interrupted' | 'cancelled';
export type TaskPriority = 'low' | 'normal' | 'high';
const priorityRank:Record<TaskPriority,number>={low:0,normal:1,high:2};
export type TaskInput = { title:string; kind:TaskKind; due:number; repeatMinutes:number; priority?:TaskPriority; retryResourceOnce?:boolean; path?:string; sheet?:string; prompt?:string };
export type ScheduledTask = TaskInput & { id:string; status:TaskStatus; runs:number; lastRun?:number; result?:string; error?:string; checkpoint?:Checkpoint; retryUsed?:true };
export type Checkpoint={stage:1|2;text:string};
export type TaskOutput=string|Checkpoint;
type State = { version:1; paused:boolean; tasks:ScheduledTask[] };
export type TaskView = { paused:boolean; tasks:ScheduledTask[] };
const kinds = ['reminder','resource','dataset','ai','briefing','research'];
const statuses = ['queued','running','paused','completed','failed','interrupted','cancelled'];
const validTime=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
function validate(t:TaskInput){
 if(typeof t.title!=='string'||!t.title.trim()||t.title.length>160||!kinds.includes(t.kind)||!validTime(t.due)||!Number.isInteger(t.repeatMinutes)||t.repeatMinutes<0||t.repeatMinutes>43200||(t.repeatMinutes!==0&&t.repeatMinutes<5))throw Error('Tugas tidak valid. Interval berulang minimal 5 menit.');
 if(t.priority!==undefined&&!['low','normal','high'].includes(t.priority))throw Error('Prioritas tidak valid.');
 if(t.retryResourceOnce!==undefined&&(typeof t.retryResourceOnce!=='boolean'||t.retryResourceOnce&&(t.kind!=='resource'||t.repeatMinutes!==0)))throw Error('Retry otomatis hanya untuk snapshot resource sekali jalan.');
 if(t.kind==='dataset'){if(typeof t.path!=='string'||!t.path.trim()||t.path.length>4096||! /\.(csv|xlsx)$/i.test(t.path)|| (t.sheet!==undefined&&(typeof t.sheet!=='string'||t.sheet.length>100)))throw Error('Pilih file CSV/XLSX yang diizinkan.');}
 else if(t.path!==undefined||t.sheet!==undefined)throw Error('Parameter file hanya untuk dataset.');
 if(t.kind==='ai'||t.kind==='research'){if(t.repeatMinutes!==0||typeof t.prompt!=='string'||!t.prompt.trim()||t.prompt.length>4000)throw Error('Tugas AI sekali jalan memerlukan instruksi maksimal 4000 karakter.');}
 else if(t.prompt!==undefined)throw Error('Instruksi AI hanya untuk tugas AI.');
}
function load(file:string):State{
 if(!existsSync(file))return {version:1,paused:false,tasks:[]};
 const raw=readFileSync(file);if(raw.length>40*1024*1024)throw Error('Data antrean terlalu besar.');
 const s=JSON.parse(raw.toString('utf8')) as State;
 if(s?.version!==1||typeof s.paused!=='boolean'||!Array.isArray(s.tasks)||s.tasks.length>100)throw Error('Data antrean tidak valid.');
 const ids=new Set<string>();
 for(const t of s.tasks){validate(t);if(typeof t.id!=='string'||! /^[0-9a-f-]{36}$/i.test(t.id)||ids.has(t.id)||!statuses.includes(t.status)||!Number.isSafeInteger(t.runs)||t.runs<0||(t.lastRun!==undefined&&!validTime(t.lastRun))||(t.result!==undefined&&(typeof t.result!=='string'||t.result.length>120000))||(t.error!==undefined&&(typeof t.error!=='string'||t.error.length>1000)))throw Error('Record antrean tidak valid.');if(t.checkpoint!==undefined&&((t.kind!=='ai'&&t.kind!=='research')||!validCheckpoint(t.checkpoint)))throw Error('Checkpoint tidak valid.');if(t.retryUsed!==undefined&&(t.retryUsed!==true||t.retryResourceOnce!==true||t.runs<1))throw Error('Status retry tidak valid.');ids.add(t.id);}
 return s;
}
function validCheckpoint(c:unknown):c is Checkpoint{if(!c||typeof c!=='object')return false;const p=c as Checkpoint;return (p.stage===1||p.stage===2)&&typeof p.text==='string'&&!!p.text.trim()&&p.text.length<=16000;}
export class TaskQueue {
 private state:State;
 private current:{id:string;controller:AbortController}|null=null;
 constructor(private file:string,private execute:(t:ScheduledTask,signal:AbortSignal)=>Promise<TaskOutput>,private notify:(t:ScheduledTask)=>void,private clock=Date.now){
  this.state=load(file);
  if(this.state.tasks.some(t=>t.status==='running'))this.change(s=>{for(const t of s.tasks)if(t.status==='running'){t.status='interrupted';t.error='ABUD berhenti sebelum hasil terkonfirmasi. Jalankan ulang secara manual.';}});
 }
 private change(fn:(s:State)=>void){const next=structuredClone(this.state);fn(next);writeFileSync(this.file+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(this.file+'.tmp',this.file);this.state=next;}
 view():TaskView{return {paused:this.state.paused,tasks:structuredClone(this.state.tasks).sort((a,b)=>a.due-b.due)};}
 private edit(id:string,fn:(t:ScheduledTask)=>void){this.change(s=>{const t=s.tasks.find(t=>t.id===id);if(!t)throw Error('Tugas tidak ditemukan.');fn(t);});}
 add(input:TaskInput){validate(input);if(input.due<=this.clock()||input.due>this.clock()+366*86400000)throw Error('Jadwal harus di masa depan, maksimal 366 hari.');if(this.state.tasks.length>=100)throw Error('Batas 100 tugas. Hapus riwayat yang tidak diperlukan.');const task:ScheduledTask={title:input.title.trim(),kind:input.kind,due:input.due,repeatMinutes:input.repeatMinutes,...(input.priority!==undefined?{priority:input.priority}:{}),...(input.retryResourceOnce===true?{retryResourceOnce:true}:{}),...(input.kind==='dataset'?{path:input.path,sheet:input.sheet}:{}),...((input.kind==='ai'||input.kind==='research')?{prompt:input.prompt!.trim()}:{}),id:randomUUID(),status:'queued',runs:0};this.change(s=>{s.tasks.push(task);});return structuredClone(task);}
 undoCreatedRoutine(expected:ScheduledTask){const t=this.state.tasks.find(x=>x.id===expected.id);if(!t||!['reminder','briefing'].includes(t.kind)||t.status!=='queued'||t.runs!==0||t.due<=this.clock()||this.current?.id===t.id||JSON.stringify(t)!==JSON.stringify(expected))return false;this.control(t.id,'cancel');return true;}
 setPaused(paused:boolean){this.change(s=>{s.paused=paused;});}
 control(id:string,action:'pause'|'resume'|'cancel'|'retry'|'delete'){
  if(action==='delete'){this.change(s=>{const t=s.tasks.find(t=>t.id===id);if(!t||this.current?.id===id||t.status==='running')throw Error('Tugas tidak dapat dihapus saat berjalan.');s.tasks=s.tasks.filter(x=>x.id!==id);});return;}
  this.edit(id,t=>{
   if(action==='pause'&&t.status==='queued')t.status='paused';
   else if(action==='resume'&&t.status==='paused'){t.status='queued';t.due=Math.max(t.due,this.clock());}
   else if(action==='retry'&&['failed','interrupted'].includes(t.status)){t.status='queued';t.due=this.clock();delete t.error;}
   else if(action==='cancel'&&['queued','paused','running','failed','interrupted'].includes(t.status)){t.status='cancelled';}
   else throw Error('Tindakan tidak sesuai status tugas.');
  });
  if(action==='cancel'&&this.current?.id===id)this.current.controller.abort();
 }
 async tick(){
  if(this.state.paused||this.current)return;
  // One scan: only due tasks compete. Higher priority first; same priority keeps due/insertion order.
  const now=this.clock();let candidate:ScheduledTask|undefined;
  for(const t of this.state.tasks)if(t.status==='queued'&&t.due<=now&&(!candidate||priorityRank[t.priority??'normal']>priorityRank[candidate.priority??'normal']||(priorityRank[t.priority??'normal']===priorityRank[candidate.priority??'normal']&&t.due<candidate.due)))candidate=t;
  const next=candidate;if(!next)return;
  const controller=new AbortController();this.current={id:next.id,controller};
  try{
   this.edit(next.id,t=>{t.status='running';t.runs++;t.lastRun=this.clock();delete t.error;});
   let result:TaskOutput;
   try{result=await this.execute(structuredClone(next),controller.signal);controller.signal.throwIfAborted();if(typeof result==='string'){if(result.length>120000||(next.kind==='ai'||next.kind==='research')&&next.checkpoint?.stage!==2)throw Error('Hasil tugas tidak valid.');}else if((next.kind!=='ai'&&next.kind!=='research')||!validCheckpoint(result)||result.stage!==(next.checkpoint?.stage??0)+1)throw Error('Checkpoint tidak valid.');}
   catch(e){if(this.state.tasks.find(t=>t.id===next.id)?.status==='running'){
     const retry=!controller.signal.aborted&&next.kind==='resource'&&next.repeatMinutes===0&&next.retryResourceOnce===true&&!next.retryUsed;
     this.edit(next.id,t=>{t.error=(e instanceof Error?e.message:'Tugas gagal').slice(0,1000);if(retry){t.retryUsed=true;t.status='queued';t.due=this.clock()+30000;}else t.status=controller.signal.aborted?'interrupted':'failed';});
     if(!retry)this.notifySafe(next.id);
   }return;}
   if(this.state.tasks.find(t=>t.id===next.id)?.status!=='running')return;
   if(typeof result!=='string'){const checkpoint=result;this.edit(next.id,t=>{t.checkpoint=checkpoint;t.status='queued';t.due=this.clock()+6000;delete t.error;});return;}
   const final=result;this.edit(next.id,t=>{t.result=final;delete t.checkpoint;delete t.error;if(t.repeatMinutes){const step=t.repeatMinutes*60000;const missed=Math.max(1,Math.floor((this.clock()-t.due)/step)+1);t.due+=step*missed;t.status='queued';}else t.status='completed';});
   this.notifySafe(next.id);
  }finally{this.current=null;}
 }
 private notifySafe(id:string){const t=this.state.tasks.find(t=>t.id===id);if(t)try{this.notify(structuredClone(t));}catch{/* notification failure must never replay completed work */}}
 shutdown(){this.current?.controller.abort();}
}
