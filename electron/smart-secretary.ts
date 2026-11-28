export type AvailabilityInput={start:string;end:string;durationMinutes:number};
export type AvailabilityResult={complete:boolean;reason:string;busyCount:number;slots:{start:string;end:string}[];checkedAt:string};
const minute=60000;
const iso=(n:number)=>new Date(n).toISOString();
function instant(v:unknown):number {return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)?Date.parse(v):NaN;}
export function availabilityWindow(input:AvailabilityInput,now=Date.now()){
 const start=instant(input.start),end=instant(input.end),duration=input.durationMinutes*minute;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<now||end<=start||end-start>24*60*minute||end>now+7*24*60*minute||!Number.isInteger(input.durationMinutes)||input.durationMinutes<15||input.durationMinutes>240||duration>end-start)throw Error('Pilih rentang masa depan maksimal 24 jam dalam 7 hari, dengan durasi 15–240 menit yang muat dalam rentang.');
 return {start,end,duration};
}
export function findAvailability(input:AvailabilityInput,data:unknown,now=Date.now()):AvailabilityResult{
 const {start,end,duration}=availabilityWindow(input,now),checkedAt=iso(now);
 const incomplete=(reason:string):AvailabilityResult=>({complete:false,reason,busyCount:0,slots:[],checkedAt});
 if(!data||typeof data!=='object')return incomplete('Respons kalender tidak valid.');
 const d=data as {items?:unknown;nextPageToken?:unknown};
 if(!Array.isArray(d.items)||d.items.length>250||d.nextPageToken)return incomplete('Data kalender belum lengkap; pilih rentang lebih pendek.');
 const busy:{start:number;end:number}[]=[];
 for(const raw of d.items){
  if(!raw||typeof raw!=='object')return incomplete('Event tidak valid.');
  const e=raw as {status?:unknown;transparency?:unknown;start?:{dateTime?:unknown;date?:unknown};end?:{dateTime?:unknown;date?:unknown}};
  if(e.status==='cancelled'||e.transparency==='transparent')continue;
  if(e.start?.date||e.end?.date)return incomplete('Ada event sepanjang hari; periksa zona waktu dan ketersediaan secara manual.');
  const a=instant(e.start?.dateTime),b=instant(e.end?.dateTime);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return incomplete('Waktu event tidak valid; tidak dapat memastikan ketersediaan.');
  if(a<end&&b>start)busy.push({start:Math.max(start,a),end:Math.min(end,b)});
 }
 busy.sort((a,b)=>a.start-b.start||a.end-b.end);
 const slots:AvailabilityResult['slots']=[];
 let cursor=start;
 const gap=(until:number)=>{const step=15*minute;let t=Math.ceil(cursor/step)*step;while(t+duration<=until&&slots.length<6){slots.push({start:iso(t),end:iso(t+duration)});t+=duration; t=Math.ceil(t/step)*step;}};
 for(const b of busy){gap(b.start);cursor=Math.max(cursor,b.end);}gap(end);
 return {complete:true,reason:slots.length?'Kandidat waktu kosong pada kalender utama saja.':'Tidak ada slot yang sesuai pada kalender utama.',busyCount:busy.length,slots,checkedAt};
}
