import { randomUUID } from 'node:crypto';
// Per-turn guard: never automatically replay a side effect with identical arguments.
const readOnly = new Set(['current_time','system_info','list_reminders','recall_history','search_notes','read_note','document_read','analyze_dataset','analyze_numbers','web_research','current_weather','skill_list','skill_catalog','window_list','window_find','window_inspect','capture_screenshot','inspect_screen','read_screen_text','calendar_upcoming']);
function canonical(v:unknown):string {
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v!==null&&typeof v==='object')return '{'+Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>JSON.stringify(k)+':'+canonical(x)).join(',')+'}';
 return JSON.stringify(v)??'null';
}
// Dispatch acknowledgement is not proof that the external effect occurred.
export function actionOutcome(name:string,result:unknown):'success'|'unverified' {
 if(['open_app','open_installed_app','open_file','open_url','open_folder','open_chrome','search_web','type_text','window_click','skill_run'].includes(name))return 'unverified';
 if(result&&typeof result==='object'&&'verified' in result&&result.verified===false)return 'unverified';
 return 'success';
}
export class AgentLoopError extends Error {}
export class TaskGuard {
 private seen=new Set<string>(); private recent:string[]=[]; private failures=0; count=0; succeeded=0; unverified=0; failed=0;
 constructor(readonly max=18){}
 begin(name:string,args:unknown){
  if(this.count>=this.max)throw Error('Batas tindakan per giliran tercapai. Lanjutkan dengan perintah baru jika perlu.');
  this.count++;
  const fingerprint=name+':'+canonical(args);
  // Exact argument cycles, not merely repeated tool names: changing pages/inputs is legitimate.
  this.recent.push(fingerprint);if(this.recent.length>9)this.recent.shift();
  for(const period of [1,2,3]){
   const window=this.recent.slice(-period*3);
   if(window.length===period*3&&window.every((x,i)=>x===window[i%period]))throw new AgentLoopError('Agent dihentikan: pola tindakan berulang tanpa kemajuan. Periksa Activity sebelum mencoba lagi.');
  }
  if(this.failures>=3)throw new AgentLoopError('Agent dihentikan setelah tiga tindakan berturut-turut gagal.');
  if(readOnly.has(name))return;
  // Browser read-only calls must be repeatable after a page change.
  if(name==='skill_run'&&args&&typeof args==='object'&&'tool' in args&&['browser_snapshot','browser_tabs','browser_console_messages','browser_network_requests','list_directory','read_file','read_text_file','read_multiple_files','search_files','get_file_info','read_graph','search_nodes','open_nodes'].includes(String(args.tool)))return;
  const key=fingerprint;
  if(this.seen.has(key))throw Error('Tindakan identik sudah dicoba pada giliran ini; tidak diulang otomatis. Periksa hasil sebelumnya.');
  this.seen.add(key);
 }
 finish(ok:boolean,verified=true){if(ok){if(verified)this.succeeded++;else this.unverified++;this.failures=0;}else {this.failed++;this.failures++;}}
}
export interface WindowTarget { handle:string;pid:number;started:string;title:string;app:string }
export interface ControlTarget { runtimeId:string;name:string;kind:string;invokable:boolean }
export class DesktopSession {
 private windows=new Map<string,WindowTarget>(); private controls=new Map<string,{window:WindowTarget;control:ControlTarget}>();
 rememberWindows(items:WindowTarget[]){this.windows.clear();this.controls.clear();return items.slice(0,40).map(w=>{const id=randomUUID();this.windows.set(id,w);return {id,app:w.app,title:w.title};});}
 window(id:string){const w=this.windows.get(id);if(!w)throw Error('ID jendela tidak berlaku. Panggil window_list pada giliran ini.');return w;}
 rememberControls(id:string,items:ControlTarget[]){const w=this.window(id);this.controls.clear();return items.slice(0,100).map(c=>{const key=randomUUID();if(c.invokable)this.controls.set(key,{window:w,control:c});return {id:c.invokable?key:null,name:c.name,kind:c.kind,invokable:c.invokable};});}
 control(id:string){const c=this.controls.get(id);if(!c)throw Error('ID tombol tidak berlaku. Baca ulang jendela sebelum klik.');return c;}
 invalidate(){this.controls.clear();}
}
