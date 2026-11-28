import { sensitiveClipboard } from './clipboard-intelligence';

export type RecentKind='GitHub issue'|'Hacker News story'|'Reddit post';
export type RecentSource={id:number;title:string;url:string;kind:RecentKind;text:string;date:string};
export type RecentMode={days:7|30|90;topic:string};
const day=86400000;
export function recentMode(title:string):RecentMode|undefined{
 const m=/^(7|30|90)d:\s*(.*)$/is.exec(title.trim());if(!m)return;
 const topic=m[2].trim();if(!topic||topic.length>155||/[\x00-\x1f\x7f]/.test(topic)||sensitiveClipboard(topic))throw Error('Topik riset publik tidak valid atau mengandung kemungkinan kredensial.');
 return {days:Number(m[1]) as RecentMode['days'],topic};
}
export function recentSourceValid(p:{kind:string;url:string;date:string},days:number,fetchedAt:string){
 if(typeof p.url!=='string'||p.url.length>350)return false;
 const when=Date.parse(p.date),end=Date.parse(fetchedAt);
 if(![7,30,90].includes(days)||!Number.isFinite(when)||!Number.isFinite(end)||when<end-days*day||when>end)return false;
 return (p.kind==='GitHub issue'&&/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull)\/[1-9]\d*$/.test(p.url))||
 (p.kind==='Hacker News story'&&/^https:\/\/news\.ycombinator\.com\/item\?id=[1-9]\d*$/.test(p.url))||
 (p.kind==='Reddit post'&&/^https:\/\/www\.reddit\.com\/r\/[A-Za-z0-9_]+\/comments\/[a-z0-9]+\/$/.test(p.url));
}
const clean=(v:unknown,max:number)=>typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
function endpoint(base:string,params:Record<string,string>){const u=new URL(base);u.search=new URLSearchParams(params).toString();return u;}
async function read(url:URL,signal:AbortSignal,request:typeof fetch):Promise<any>{
 const combined=AbortSignal.any([signal,AbortSignal.timeout(12000)]);combined.throwIfAborted();
 const r=await request(url,{signal:combined,redirect:'error',credentials:'omit',headers:{accept:'application/json','User-Agent':'ABUD-OS/1.0 (public research assistant)'}});
 if(!r.ok)throw Error('HTTP '+r.status);
 const reader=r.body?.getReader();if(!reader)throw Error('Empty response');let bytes=0,text='';const decoder=new TextDecoder();
 try{while(true){combined.throwIfAborted();const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1024*1024)throw Error('Response exceeds limit');text+=decoder.decode(value,{stream:true});}combined.throwIfAborted();return JSON.parse(text+decoder.decode());}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function collectRecent(mode:RecentMode,signal:AbortSignal,request:typeof fetch=fetch,now=Date.now()){
 signal.throwIfAborted();const validated=recentMode(`${mode.days}d: ${mode.topic}`);if(!validated||!Number.isFinite(now))throw Error('Periode riset tidak valid.');
 const {days,topic}=validated,fetchedAt=new Date(now).toISOString(),start=now-days*day;const sources:RecentSource[]=[],issues:string[]=[];
 const add=(kind:RecentKind,title:unknown,body:unknown,url:unknown,when:unknown)=>{
  if(typeof url!=='string'||typeof when!=='string')return;const ms=Date.parse(when);if(!Number.isFinite(ms))return;
  const date=new Date(ms).toISOString(),t=clean(title,220),text=clean(`${t} ${clean(body,700)}`,920);
  if(t.length<8||text.length<20||!recentSourceValid({kind,url,date},days,fetchedAt)||sources.some(s=>s.url===url)||sources.filter(s=>s.kind===kind).length>=2)return;
  sources.push({id:sources.length+1,title:t,url,kind,text,date});
 };
 async function source(name:string,fn:()=>Promise<void>){signal.throwIfAborted();const before=sources.length;try{await fn();signal.throwIfAborted();if(sources.length===before)issues.push(`${name}: tidak ada hasil dalam periode yang dapat digunakan.`);}catch{signal.throwIfAborted();issues.push(`${name}: layanan gagal, dibatasi, atau respons tidak valid.`);}}
 await source('GitHub',async()=>{const r=await read(endpoint('https://api.github.com/search/issues',{q:`${topic} created:>=${new Date(start).toISOString().slice(0,10)}`,sort:'created',order:'desc',per_page:'10'}),signal,request);if(!Array.isArray(r?.items))throw Error('Invalid GitHub result');for(const p of r.items.slice(0,10))add('GitHub issue',p?.title,p?.body,p?.html_url,p?.created_at);});
 await source('Hacker News',async()=>{const r=await read(endpoint('https://hn.algolia.com/api/v1/search_by_date',{query:topic,tags:'story',numericFilters:`created_at_i>=${Math.floor(start/1000)}`,hitsPerPage:'10'}),signal,request);if(!Array.isArray(r?.hits))throw Error('Invalid HN result');for(const p of r.hits.slice(0,10)){if(typeof p?.objectID==='string'&&/^[1-9]\d*$/.test(p.objectID))add('Hacker News story',p.title,p.story_text,`https://news.ycombinator.com/item?id=${p.objectID}`,p.created_at);}});
 await source('Reddit',async()=>{const r=await read(endpoint('https://www.reddit.com/search.json',{q:topic,sort:'new',t:days===7?'week':days===30?'month':'year',limit:'10',raw_json:'1'}),signal,request);if(!Array.isArray(r?.data?.children))throw Error('Invalid Reddit result');for(const c of r.data.children.slice(0,10)){const p=c?.data;if(typeof p?.subreddit==='string'&&/^[A-Za-z0-9_]+$/.test(p.subreddit)&&typeof p?.id==='string'&&/^[a-z0-9]+$/.test(p.id)&&typeof p?.created_utc==='number'&&Number.isFinite(p.created_utc)&&Math.abs(p.created_utc)<=8640000000000)add('Reddit post',p.title,p.selftext,`https://www.reddit.com/r/${p.subreddit}/comments/${p.id}/`,new Date(p.created_utc*1000).toISOString());}});
 signal.throwIfAborted();if(!sources.length)throw Error('Tidak ada sumber publik terbaru yang berhasil dibaca. '+issues.join(' '));
 return {sources,issues,fetchedAt,windowDays:days};
}
