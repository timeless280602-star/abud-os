export type QuietSettings={quietHours:boolean;quietStart:string;quietEnd:string};
const minutes=(s:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
export function inQuietHours(p:QuietSettings,now=new Date()):boolean{
 if(!p.quietHours)return false;
 const a=minutes(p.quietStart),b=minutes(p.quietEnd),m=now.getHours()*60+now.getMinutes();
 if(!Number.isFinite(a)||!Number.isFinite(b)||a===b)return false;
 return a<b?m>=a&&m<b:m>=a||m<b;
}
// Explicitly scheduled alarms are not unsolicited notifications.
export function routineNotification(kind:string,success:boolean,p:QuietSettings,now=new Date()){
 const alarm=kind==='reminder'&&success;
 return {alarm,toast:alarm||!inQuietHours(p,now)};
}
