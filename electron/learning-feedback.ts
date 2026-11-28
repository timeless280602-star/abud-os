// Independent bounded feedback learning: no raw chat, model calls, or tool permissions.
export type StylePrefs={conversationStyle:'casual'|'formal';responseLength:'short'|'balanced'|'detailed'};
type Choice='short'|'balanced'|'detailed'|'casual'|'formal';
export type LearningCommand={kind:'help'|'on'|'off'|'status'|'undo'|'invalid'}|{kind:'feedback';choice:Choice};
const choices:readonly Choice[]=['short','balanced','detailed','casual','formal'];
export const learningHelp='/learn on — izinkan deteksi preferensi sesi ini\n/learn off — matikan deteksi\n/learn feedback short|balanced|detailed|casual|formal\n/learn status — status dan riwayat sesi\n/learn undo — kembalikan perubahan terakhir jika belum berubah.\nContoh saat aktif: Bud, mulai sekarang jawab lebih singkat.';
export function learningCommand(raw:string,enabled:boolean):LearningCommand|undefined{
 const t=raw.trim().replace(/^(?:abud|bud)[,\s]+/i,'').toLowerCase().replace(/[.!]$/,'').trim();
 if(/^\/learn(?:\s|$)/.test(t)){
  const s=t.slice(6).trim();if(!s||s==='help')return {kind:'help'};
  if(s==='on'||s==='off'||s==='status'||s==='undo')return {kind:s};
  const c=s.match(/^feedback (short|balanced|detailed|casual|formal)$/)?.[1] as Choice|undefined;
  return c&&choices.includes(c)?{kind:'feedback',choice:c}:{kind:'invalid'};
 }
 if(!enabled)return;
 const m=t.match(/^mulai sekarang (?:jawab|gunakan gaya) (?:lebih )?(singkat|ringkas|seimbang|rinci|detail|santai|formal)$/);
 if(!m)return;
 const map:Record<string,Choice>={singkat:'short',ringkas:'short',seimbang:'balanced',rinci:'detailed',detail:'detailed',santai:'casual',formal:'formal'};
 return {kind:'feedback',choice:map[m[1]]};
}
const snapshot=(p:StylePrefs):StylePrefs=>({conversationStyle:p.conversationStyle,responseLength:p.responseLength});
const same=(a:StylePrefs,b:StylePrefs)=>a.conversationStyle===b.conversationStyle&&a.responseLength===b.responseLength;
export function propose(p:StylePrefs,c:Choice):StylePrefs{const next=snapshot(p);if(c==='casual'||c==='formal')next.conversationStyle=c;else if(c==='short'||c==='balanced'||c==='detailed')next.responseLength=c;else throw Error('Feedback tidak valid.');return next;}
export class LearningFeedback{
 private enabled=false;
 private history:{before:StylePrefs;after:StylePrefs}[]=[];
 get active(){return this.enabled;}
 enable(){this.enabled=true;}
 disable(){this.enabled=false;}
 clear(){this.disable();this.history=[];}
 view(){return this.history.map(x=>({before:snapshot(x.before),after:snapshot(x.after)}));}
 apply(current:StylePrefs,before:StylePrefs,after:StylePrefs,save:(p:StylePrefs)=>void){
  if(!same(current,before)||same(before,after))return false;
  if(!['casual','formal'].includes(after.conversationStyle)||!['short','balanced','detailed'].includes(after.responseLength))throw Error('Preferensi tidak valid.');
  save(snapshot(after));this.history.unshift({before:snapshot(before),after:snapshot(after)});this.history=this.history.slice(0,10);return true;
 }
 undoTarget(current:StylePrefs){const last=this.history[0];return last&&same(current,last.after)?snapshot(last.before):undefined;}
 undo(current:StylePrefs,expected:StylePrefs,save:(p:StylePrefs)=>void){const target=this.undoTarget(current);if(!target||!same(target,expected))return false;save(target);this.history.shift();return true;}
}
