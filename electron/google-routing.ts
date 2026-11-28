import {planWorkspace,type WorkspaceInput} from './google-workspace';
import type {CalendarInput} from './calendar';
import {localRoutine} from './local-routine';
export type GoogleRoute={input:WorkspaceInput}|{help:string}|{exportKind:'docsCreate'|'slidesCreate'}|{calendarEvent:CalendarInput};
// A private command is parsed on-device. No Google account content or free-form targets enter a cloud classifier.
export function googleRoute(raw:string,now=new Date()):GoogleRoute|undefined {
 if(raw.length>51000||/\x00/.test(raw))return;
 const t=raw.trim().replace(/^(?:(?:oke|ok|nah|sip|bud|abud|coba|tolong|sekarang|terus|lu|lo|kamu|gue|gw|saya|mau|please)[,.!?:\s]+){0,8}/i,'').trim();
 const head=t.split(/\b(?:isi|body)\s*:/i)[0];
 const service=/\b(?:gmail|email|google (?:calendar|kalender|drive|docs|sheets|slides|meet|tasks|contacts)|kalender|agenda|jadwal|spreadsheet|presentasi|kontak google|channel youtube|ruang meet|link meet|meeting meet|task list)\b/i.test(head);
 if(!service)return;
 if(/\b(?:jangan|tidak perlu|gak usah|nggak usah|batal|don't|do not|contoh|misalnya|andaikan)\b/i.test(head))return {help:'Tidak ada tindakan Google dijalankan.'};
 if(/\b(?:bagaimana cara|how to|apa itu|apa bedanya)\b/i.test(head))return;
 const help=(msg:string):GoogleRoute=>({help:msg});
 const route=(input:WorkspaceInput):GoogleRoute=>{try{planWorkspace(input);return {input};}catch{return help('Detail Google belum valid. Gunakan panel Settings → Integrations untuk melengkapinya. Belum ada perubahan.');}};
 // A second action in a command header is never inferred or executed automatically.
 if(/\b(?:lalu|kemudian|dan|terus|and|then)\s+(?:hapus|kirim|buat|buka|ubah|send|delete|create|upload|share)\b/i.test(head))return help('Gue bisa bantu satu tindakan Google dulu. Pilih tindakan pertama; belum ada perubahan.');
 if(/^(?:riset|research|pelajari|telaah|review|cari (?:artikel|jurnal|referensi|informasi))\b/i.test(t))return;
 // ABUD_GMAIL_NATURAL_HOTFIX: bounded, local, read-only phrases.
 const gmailListQuery=()=>['in:inbox',/\bpenting\b/i.test(t)?'is:important':'',/\b(?:belum dibaca|belum gue baca|belum gw baca|unread)\b/i.test(t)?'is:unread':'',/\bhari ini\b/i.test(t)?'newer_than:1d':''].filter(Boolean).join(' ');
 const gmailTail=String.raw`(?:\s+(?:baru|terbaru|penting|belum dibaca|belum gue baca|belum gw baca|unread|hari ini|inbox|gue|gw|saya|aku|my|dong|ya))*`;
 if(new RegExp('^(?:cek|lihat|tampilkan|baca|bacain|check|list)\\s+(?:5|lima)\\s+(?:email|gmail)'+gmailTail+'[.!?]*$','i').test(t))return route({operation:'gmailList',query:gmailListQuery()});
 if(new RegExp('^(?:ada|apakah ada)\\s+(?:email|gmail)'+gmailTail+'(?:\\s+(?:nggak|gak|enggak|tidak|kah))?[.!?]*$','i').test(t))return route({operation:'gmailList',query:gmailListQuery()});
 if(new RegExp('^(?:cek|lihat|tampilkan|baca|bacain|check|list)\\s+(?:email|gmail)'+gmailTail+'[.!?]*$','i').test(t))return route({operation:'gmailList',query:gmailListQuery()});
 if(/^(?:hari ini|besok)\s+(?:gue|gw|saya|aku)\s+ada\s+(?:jadwal|agenda)\s+apa(?:\s+(?:aja|saja))?[.!?]*$/i.test(t))return route({operation:'calendarList',query:/^besok/i.test(t)?'tomorrow':'today'});
 if(/^(?:cek|lihat|tampilkan)\s+(?:daftar\s+)?(?:tugas(?:\s+di)?\s+google tasks|google tasks)(?:\s+(?:gue|gw|saya|aku|dong|ya))*[.!?]*$/i.test(t))return route({operation:'tasksList',id:'@default'});
 if(/^(?:cek|lihat|tampilkan|daftar|list)\s+(?:kontak google|google contacts)(?:\s+(?:gue|gw|saya|aku|dong|ya))*[.!?]*$/i.test(t))return route({operation:'contactsList'});
 if(/^(?:cek|lihat|tampilkan|baca|cari|check|list)\s+(?:email|gmail)(?:\s+(?:gue|gw|saya|aku|my|di gmail))?(?:\s+(?:penting|belum dibaca|hari ini|terbaru|inbox|gue|gw|saya|aku|dong|ya))*[.!?]*$/i.test(t))return route({operation:'gmailList',query:['in:inbox',/\bpenting\b/i.test(t)?'is:important':'',/belum dibaca/i.test(t)?'is:unread':'',/hari ini/i.test(t)?'newer_than:1d':''].filter(Boolean).join(' ')});
 let m=/^(?:cari|search)\s+(?:email|gmail)\s+(?:tentang|query:|about)\s+(.{1,300})$/i.exec(t);if(m)return route({operation:'gmailList',query:m[1]});
 m=/^(?:baca|read)\s+(?:email|gmail)\s+(?:id\s*:?\s*)([A-Za-z0-9_-]+)[.!?]?$/i.exec(t);if(m)return route({operation:'gmailRead',id:m[1]});
 m=/^(buat(?:kan)?\s+draft|bikin\s+draft|draft|kirim|send)\s+(?:email|gmail)\s+(?:ke|to)\s+(\S+)\s+(?:subjek|subject)\s*:\s*([^\r\n]{1,160}?)\s+(?:isi|body)\s*:\s*([\s\S]+)$/i.exec(t);if(m)return route({operation:/^(?:kirim|send)$/i.test(m[1])?'gmailSend':'gmailDraft',to:m[2],title:m[3],body:m[4]});
 if(/^(?:(?:cek|lihat|tampilkan|list|check)\s+)?(?:jadwal|agenda|kalender|google calendar)(?:\s+(?:gue|gw|saya|aku|my|besok|hari ini|mendatang|nanti|apa aja|ada apa aja|ada apa saja|dong|ya))*[?!\.]*$/i.test(t))return route({operation:'calendarList',query:/besok/i.test(t)?'tomorrow':/hari ini/i.test(t)?'today':'upcoming'});
 // Calendar writes require explicit clock, date (today/tomorrow), and duration. Existing native confirmation is reused.
 m=/^(?:buat(?:kan)?|bikin|jadwalkan|masuk(?:in|kan)|tambah(?:kan)?)\s+(?:event |acara )?(.{1,100}?)\s+((?:besok |hari ini )?(?:jam|pukul)\s+[^\r\n]{1,60}?)\s+durasi\s+(\d{1,3})\s+menit\s+(?:ke|di)\s+(?:google calendar|google kalender|kalender)[.!?]*$/i.exec(t);
 if(m){const r=localRoutine('ingatkan '+m[1]+' '+m[2],now),duration=Number(m[3]);if(r?.kind!=='reminder'||duration<1||duration>720)return help('Jam atau durasi belum jelas. Belum ada event dibuat.');return {calendarEvent:{title:m[1],start:new Date(r.due).toISOString(),end:new Date(r.due+duration*60000).toISOString(),reminderMinutes:10,meet:false}};}
 if(/^(?:buat(?:kan)?|bikin|jadwalkan|masuk(?:in|kan)|tambah(?:kan)?)\b/i.test(t)&&/\b(?:google calendar|google kalender|kalender)\b/i.test(head))return help('Meeting-nya berlangsung berapa menit? Sebutkan judul, jam pagi/malam dan durasi, misalnya: Jadwalkan rapat jam 8 malam durasi 30 menit ke kalender. Belum ada event dibuat.');
 if(/^(?:cek|lihat|tampilkan|daftar|list)\s+(?:file\s+(?:di\s+)?(?:google\s+)?drive|google drive)(?:\s+(?:gue|gw|saya|aku|dong|ya))*[.!?]*$/i.test(t))return route({operation:'driveList'});
 if(/^(?:buat(?:kan)?|bikin|create)\s+(?:ruang|link|meeting|room)\s+(?:google\s+)?meet[.!?]*$/i.test(t))return route({operation:'meetCreate'});
 if(/^(?:cek|lihat|tampilkan|list)\s+(?:google tasks|tugas google|task list|tugas di google tasks)[.!?]*$/i.test(t))return route({operation:'tasksList',id:/task list/i.test(t)?undefined:'@default'});
 m=/^(?:buat(?:kan)?|bikin|tambah(?:kan)?|create)\s+(?:tugas|task)\s+(?:di\s+google tasks|google tasks)\s+(.{1,160})$/i.exec(t);if(m)return route({operation:'tasksCreate',id:'@default',title:m[1]});
 if(/^(?:cek|lihat|tampilkan|daftar|list)\s+(?:kontak google|google contacts)[.!?]*$/i.test(t))return route({operation:'contactsList'});
 if(/^(?:cek|lihat|tampilkan|info|list)\s+(?:info(?:rmasi)?\s+)?channel youtube(?:\s+(?:gue|gw|saya|aku|my))*[.!?]*$/i.test(t))return route({operation:'youtubeList'});
 if(/^(?:simpan|buat(?:kan)?|jadikan|ubah|export)\s+(?:hasil riset|ringkasan|rangkuman)(?:\s+(?:tadi|tersebut|sebelumnya))?\s+(?:ke|di|jadi|menjadi)\s+(?:google docs|google slides)[.!?]*$/i.test(t))return {exportKind:/google slides/i.test(t)?'slidesCreate':'docsCreate'};
 m=/^(?:buat(?:kan)?|bikin|create)\s+(?:(?:dokumen|document)\s+(?:di\s+)?google docs|google docs|(?:spreadsheet|tabel)(?:\s+(?:di\s+)?google sheets)?|google sheets|(?:presentasi|slide)(?:\s+(?:di\s+)?google slides)?|google slides)\s+([\s\S]+)$/i.exec(t);
 if(m){const op=/\b(?:sheets|spreadsheet|tabel)\b/i.test(t.slice(0,t.length-m[1].length))?'sheetsCreate':/\b(?:slides|slide|presentasi)\b/i.test(t.slice(0,t.length-m[1].length))?'slidesCreate':'docsCreate';const parts=m[1].split(/\s+(?:isi|body)\s*:\s*/i);const title=parts.shift()?.replace(/^(?:judul|berjudul|title)\s*:?\s*/i,'').trim();if(!title||parts.length!==1||!parts[0].trim())return help('Kasih judul dan isi yang mau dibuat, atau simpan hasil riset tadi ke Google Docs/Slides. Belum ada file dibuat.');return route({operation:op,title,body:parts[0]});}
 if(/^(?:cek|lihat|baca|cari|buat(?:kan)?|bikin|tambah(?:kan)?|kirim|simpan|ubah|hapus|list|create|send|check|read|upload|download)\b/i.test(t))return help('Permintaan Google ini belum punya detail atau operasi yang didukung. Buka Settings → Integrations untuk memilih layanan dan mengisi detail. Belum ada tindakan.');
}
export function googleExport(kind:'docsCreate'|'slidesCreate',ctx:{topic:string;summary?:string;report?:string;sources?:{title:string;url:string}[];article?:{title:string;url:string}}|undefined):WorkspaceInput|undefined{
 if(!ctx)return;const content=ctx.summary||ctx.report;if(!content||/^(?:Ringkasan sebelumnya belum|Belum ada)/i.test(content))return;
 const sources=[...(ctx.article?[ctx.article]:[]),...(ctx.sources??[])].filter((s,i,a)=>a.findIndex(x=>x.url===s.url)===i).slice(0,4);if(!sources.length)return;
 const title=('Riset: '+ctx.topic).slice(0,160),refs=sources.map(s=>s.title+' — '+s.url).join('\n');
 if(kind==='docsCreate')return {operation:kind,title,body:content+'\n\nSumber:\n'+refs};
 // Preserve actual evidence; no fabricated additional points.
 const points=content.split('\n').filter(p=>/^\d+\.\s+/.test(p)).slice(0,8);if(!points.length)return;
 return {operation:kind,title,body:JSON.stringify([{title:'Ringkasan '+ctx.topic.slice(0,100),body:'Draf dari hasil riset publik ABUD.'},...points.map((p,i)=>({title:'Temuan '+(i+1),body:p.slice(0,1800)})),{title:'Sumber dan batasan',body:(refs+'\nKlaim belum diverifikasi independen.').slice(0,1800)}])};
}
