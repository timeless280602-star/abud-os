import type { CalendarEvent } from './calendar';
import type { TaskView } from './task-queue';

export function safeMeetUrl(value:string):string {
 const u=new URL(value);
 if(u.protocol!=='https:'||u.hostname!=='meet.google.com'||u.port||u.username||u.password||!/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/.test(u.pathname))throw Error('Hanya link Google Meet langsung yang didukung.');
 return 'https://meet.google.com'+u.pathname.replace(/\/$/,'');
}
export type MeetingPlan={id:string;title:string;due:number;url:string;status:'armed'|'opened'|'skipped'|'failed'|'cancelled'};
export class MeetingLauncher {
 private plan?:MeetingPlan;
 constructor(private open:(url:string)=>Promise<unknown>,private clock=Date.now){}
 view(){return this.plan?{title:this.plan.title,due:this.plan.due,status:this.plan.status}:null;}
 arm(e:CalendarEvent){
  const now=this.clock(),due=Date.parse(e.start);
  if(!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(e.start)||!Number.isFinite(due)||due<=now||due-now>24*3600000)throw Error('Pilih meeting dalam 24 jam ke depan.');
  this.plan={id:e.id,title:e.title.slice(0,300),due,url:safeMeetUrl(e.meetUrl),status:'armed'};return this.view();
 }
 voiceTarget(){const p=this.plan;return p?.status==='opened'&&this.clock()-p.due<=15*60000?{...p}:null;}
 cancel(){if(this.plan&&['armed','opened'].includes(this.plan.status))this.plan.status='cancelled';return this.view();}
 async tick(blocked:boolean){const p=this.plan,now=this.clock();if(!p||p.status!=='armed'||now<p.due)return null;
  if(blocked||now-p.due>5*60000){p.status='skipped';return this.view();}
  // Mark consumed before the asynchronous launch. No automatic retry.
  p.status='opened';try{await this.open(p.url);}catch{p.status='failed';}return this.plan===p?this.view():null;
 }
}
export function mobileSummary(queue:TaskView|null,events:CalendarEvent[],calendarState:'connected'|'disconnected'|'unavailable',at:number){
 return {at,calendarState,paused:queue?.paused??null,tasks:(queue?.tasks??[]).slice(0,20).map(t=>({title:t.title,kind:t.kind,due:t.due,status:t.status,runs:t.runs})),events:events.slice(0,10).map(e=>({title:e.title,start:e.start,end:e.end}))};
}
export function meetingContext(transcript:string,visual:string[]){return [transcript,'CATATAN VISUAL (hasil model, belum terverifikasi)',...visual].join('\n');}

export const MOBILE_FILE_LIMIT=8*1024*1024;
export function prepareMobileFile(name:string,bytes:Uint8Array){
 if(!bytes.length||bytes.length>MOBILE_FILE_LIMIT)throw Error('Ukuran file harus 1 byte sampai 8 MiB.');
 // The desktop user selects a file. Never accept a path or URL from mobile.
 const clean=name.replace(/[\x00-\x1f\x7f]/g,'_').replace(/[\\/]/g,'_');
 if(!clean||clean.length>180||!/\.(png|jpe?g|pdf|docx|xlsx|pptx|txt|csv)$/i.test(clean))throw Error('Format/nama file tidak didukung.');
 return {name:clean,size:bytes.length,base64:Buffer.from(bytes).toString('base64')};
}
