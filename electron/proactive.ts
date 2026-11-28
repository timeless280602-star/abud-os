import {inQuietHours,type QuietSettings} from '../shared/routine';
import type {TaskView} from './task-queue';
export type ProactiveCommand={kind:'help'|'now'|'on'|'off'|'status'|'invalid'}|{kind:'daily';time:string};
export const proactiveHelp='Perintah lokal: /proactive now (briefing), /proactive daily HH:mm (jadwal briefing setiap 24 jam), /proactive on (saran sesi ini), /proactive off (matikan saran), /proactive status. Kelola jadwal briefing di Tasks/Secretary. Jadwal yang sudah tersimpan terpisah dari saran sesi.';
const validTime=(s:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
export function proactiveCommand(input:string):ProactiveCommand|undefined{
 const s=input.trim().replace(/^(?:abud|bud)[, ]+\s*/i,'').replace(/[.!?]$/,'').trim().toLowerCase();
 if(s==='briefing sekarang'||s==='ringkasan tugas hari ini'||s==='/proactive now')return {kind:'now'};
 if(s==='aktifkan bantuan proaktif'||s==='/proactive on')return {kind:'on'};
 if(s==='matikan bantuan proaktif'||s==='/proactive off')return {kind:'off'};
 if(s==='/proactive status')return {kind:'status'};
 if(s==='/proactive'||s==='/proactive help')return {kind:'help'};
 const daily=/^(?:\/proactive daily|briefing harian jam) (\d{2}:\d{2})$/.exec(s);
 if(daily&&validTime(daily[1]))return {kind:'daily',time:daily[1]};
 if(/^\/proactive(?:\s|$)/.test(s)||/^briefing harian jam\b/.test(s))return {kind:'invalid'};
}
export function nextBriefing(time:string,now=new Date()):number{
 if(!validTime(time)||!Number.isFinite(now.getTime()))throw Error('Waktu briefing tidak valid.');
 const [h,m]=time.split(':').map(Number),due=new Date(now);due.setHours(h,m,0,0);if(due<=now)due.setDate(due.getDate()+1);return due.getTime();
}
export const dailyTitle='ABUD · Briefing harian proaktif';
export function existingDaily(queue:TaskView){return queue.tasks.some(t=>t.kind==='briefing'&&t.title===dailyTitle&&['queued','running','paused','failed','interrupted'].includes(t.status));}
export type AdvisorInput={now:Date;preferences:QuietSettings;blocked:boolean;freeBytes:number;totalBytes:number;queue:TaskView};
export type Advisory={kind:'memory'|'tasks';message:string};
export class ProactiveAdvisor{
 private enabled=false;private lastCheck=-Infinity;private delivered=new Set<Advisory['kind']>();
 get active(){return this.enabled;}
 enable(){if(!this.enabled){this.enabled=true;this.lastCheck=-Infinity;this.delivered.clear();}}
 disable(){this.enabled=false;this.lastCheck=-Infinity;this.delivered.clear();}
 check(input:AdvisorInput):Advisory|undefined{
  if(!this.enabled||input.blocked||inQuietHours(input.preferences,input.now))return;
  const now=input.now.getTime();if(!Number.isFinite(now)||now-this.lastCheck<60000)return;
  this.lastCheck=now;
  let a:Advisory|undefined;
  if(!this.delivered.has('memory')&&Number.isFinite(input.freeBytes)&&Number.isFinite(input.totalBytes)&&input.totalBytes>0&&input.freeBytes>=0&&input.freeBytes<input.totalBytes&&input.freeBytes<1.5*2**30)a={kind:'memory',message:'RAM bebas di bawah 1,5 GiB. Pertimbangkan menutup aplikasi berat sebelum menjalankan AI lokal.'};
  else if(!this.delivered.has('tasks')&&!input.queue.paused&&input.queue.tasks.some(t=>t.status==='failed'||t.status==='interrupted'))a={kind:'tasks',message:'Ada tugas gagal atau terputus. Periksa menu Tasks sebelum mencoba ulang.'};
  if(a)this.delivered.add(a.kind);return a;
 }
}
