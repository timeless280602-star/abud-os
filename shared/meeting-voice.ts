export type MeetingPhase='join'|'observe';
export function meetingIntent(text:string):MeetingPhase|null {
 const s=normalize(text).replace(/^(?:hey |hai |halo )?(?:abud|bud) /,'');
 if(/^(?:join meeting|gabung meeting|gabung ke meeting|masuk meeting|ikut meeting)(?: sekarang)?$/.test(s))return 'join';
 if(/^(?:mulai observasi|mulai observasi meeting|mulai notulen meeting|catat meeting)(?: sekarang)?$/.test(s))return 'observe';
 return null;
}
function normalize(s:string){return s.toLowerCase().normalize('NFKC').replace(/[.,!?]/g,' ').replace(/\s+/g,' ').trim();}
export function meetingReply(s:string):'yes'|'no'|'unknown'{
 const t=normalize(s).replace(/^(?:abud|bud) /,'').replace(/ (?:abud|bud)$/,'');
 if(/^(?:ya|iya|oke|ok|setuju|izinkan|silakan|lanjut|ya setuju|oke setuju|yes)$/.test(t))return 'yes';
 if(/^(?:tidak|nggak|enggak|gak|batal|batalkan|jangan|tidak setuju|no)$/.test(t))return 'no';
 return 'unknown';
}
export class MeetingVoiceGate {
 private pending:{phase:MeetingPhase;key:string;until:number}|null=null;
 constructor(private clock=Date.now){}
 issue(phase:MeetingPhase,key:string){this.pending={phase,key,until:this.clock()+45000};}
 cancel(){this.pending=null;}
 answer(text:string,key:string){const p=this.pending;this.pending=null;if(!p||p.key!==key||this.clock()>p.until||meetingReply(text)!=='yes')return null;return p.phase;}
}
