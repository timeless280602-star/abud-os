import type { TaskView } from './task-queue';
import type { Reminder } from './scheduler';
export function localBriefing(queue:TaskView,reminders:Reminder[],freeBytes:number,totalBytes:number,now=new Date()):string{
 const time=now.getTime(),end=new Date(now);end.setHours(23,59,59,999);
 const today=(due:number)=>due>=time&&due<=end.getTime();
 const r=reminders.filter(x=>!x.fired&&today(x.due));
 const t=queue.tasks.filter(x=>x.kind!=='briefing'&&x.status==='queued'&&today(x.due));
 const issues=queue.tasks.filter(x=>x.status==='failed'||x.status==='interrupted').length;
 const entries=[...r.map(x=>({title:x.title,due:x.due})),...t.map(x=>({title:x.title,due:x.due}))].sort((a,b)=>a.due-b.due);
 const gb=(n:number)=>(n/2**30).toFixed(1);
 return ['Briefing lokal ABUD — '+now.toLocaleString('id-ID'),`RAM bebas: ${gb(freeBytes)} / ${gb(totalBytes)} GiB`, `Antrean: ${queue.paused?'dijeda':'aktif'}`,`Jadwal lokal tersisa hari ini: ${entries.length}`, ...entries.slice(0,20).map(x=>`${new Date(x.due).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})} — ${x.title}`),...(entries.length>20?[`... ${entries.length-20} lainnya di menu Tasks/Secretary`]:[]),`Tugas gagal/terputus: ${issues}`, 'Hanya data lokal saat briefing dibuat; tidak mencakup Google Calendar, berita atau cuaca.'].join('\n');
}
