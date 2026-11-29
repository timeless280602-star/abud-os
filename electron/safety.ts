import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
export type SafetyState={locked:boolean;reason:string;unclean:boolean};
const safeMethods=new Set(['snapshot','metrics','phoneStatus','taskList','reminderList','calendarStatus','meetingArmStatus','resourceStatus','skillStatus','voiceStatus','platformCapabilities','backupList','diagnostics','emergencyStatus','missionStatus','usageReport','inboxList','monitorList','emergencyStop','emergencyResume','stop','wakeStop','phoneStop','alarmStop','meetingVoiceCancel','meetingDisarm','mobileUnshare']);
export function allowedWhileLocked(method:string){return safeMethods.has(method);}
export class SafetySession {
 private state:SafetyState; private epoch=0;
 constructor(private file:string){
  let previous:{running:boolean;locked:boolean;reason:string}|undefined;
  if(existsSync(file))try{const p=JSON.parse(readFileSync(file,'utf8'));if(typeof p.running!=='boolean'||typeof p.locked!=='boolean'||typeof p.reason!=='string')throw Error('invalid');previous=p;}catch{previous={running:true,locked:true,reason:'Status sesi tidak dapat dibaca'};}
  const unclean=previous?.running===true;
  this.state={locked:unclean||previous?.locked===true,reason:unclean?'Sesi sebelumnya tidak ditutup normal. Periksa pekerjaan sebelum Resume.':previous?.locked?previous.reason:'',unclean};this.persist(true);
 }
 private persist(running:boolean,state=this.state){writeFileSync(this.file+'.tmp',JSON.stringify({running,locked:state.locked,reason:state.reason}),{mode:0o600});renameSync(this.file+'.tmp',this.file);}
 view(){return {...this.state};}
 get locked(){return this.state.locked;}
 token(){return this.epoch;}
 valid(token:number){return !this.locked&&token===this.epoch;}
 assert(token=this.epoch){if(!this.valid(token))throw Error('ABUD dikunci Emergency Stop. Resume dari PC dahulu.');}
 lock(reason:string){this.epoch++;this.state={...this.state,locked:true,reason};this.persist(true);}
 resume(){const next={locked:false,reason:'',unclean:false};this.persist(true,next);this.epoch++;this.state=next;}
 close(){this.persist(false);}
}
export function localBudget(freeBytes:number){if(!Number.isFinite(freeBytes)||freeBytes<1.5*2**30)return {allowed:false,maxTokens:0};return {allowed:true,maxTokens:freeBytes<4*2**30?1024:4096};}
