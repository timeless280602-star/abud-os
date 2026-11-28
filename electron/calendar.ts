import {workspaceScopes,grantedServices,planWorkspace,executeWorkspace,displayWorkspace,verifyWorkspaceResult,gmailMetadataPlan,gmailMetadata,type WorkspaceService,type WorkspaceInput} from "./google-workspace";
import {availabilityWindow,findAvailability,type AvailabilityInput} from "./smart-secretary";
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
export type CalendarInput={title:string;start:string;end:string;reminderMinutes:number;meet:boolean};
export type CalendarEvent={id:string;title:string;start:string;end:string;url:string;meetUrl:string;conferenceStatus:string};
type Client={id:string;secret:string};
type Credentials={client:Client;refresh:string;scopes?:string[]};
type Vault={available:()=>boolean;encrypt:(s:string)=>Buffer;decrypt:(b:Buffer)=>string};
const endpoint='https://www.googleapis.com/calendar/v3/calendars/primary/events';
export function parseClient(raw:string):Client {
 const c=JSON.parse(raw)?.installed;
 if(!c||typeof c.client_id!=='string'||!c.client_id.endsWith('.apps.googleusercontent.com')||typeof c.client_secret!=='string'||!c.client_secret||c.client_id.length>300||c.client_secret.length>300)throw Error('Pilih JSON OAuth client Desktop app dari Google Cloud.');
 return {id:c.client_id,secret:c.client_secret};
}
export function makeEvent(input:CalendarInput, id=randomUUID().replace(/-/g,''),now=Date.now()){
 const start=Date.parse(input.start),end=Date.parse(input.end);
 if(!input.title.trim()||input.title.length>160||![input.start,input.end].every(x=>/(?:Z|[+-]\d{2}:\d{2})$/.test(x))||!Number.isFinite(start)||!Number.isFinite(end)||start<=now||end<=start||end-start>7*86400000||!Number.isInteger(input.reminderMinutes)||input.reminderMinutes<0||input.reminderMinutes>40320)throw Error('Judul, waktu mulai/selesai atau reminder tidak valid.');
 return {id,summary:input.title.trim(),start:{dateTime:new Date(start).toISOString()},end:{dateTime:new Date(end).toISOString()},reminders:{useDefault:false,overrides:[{method:'popup',minutes:input.reminderMinutes}]},...(input.meet?{conferenceData:{createRequest:{requestId:id,conferenceSolutionKey:{type:'hangoutsMeet'}}}}:{})};
}
function publicEvent(e:any):CalendarEvent {const safe=(s:unknown,host:string)=>{try{const u=new URL(String(s));return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password?u.href:'';}catch{return '';}};return {id:String(e.id??''),title:String(e.summary??'(Tanpa judul)').slice(0,300),start:String(e.start?.dateTime??e.start?.date??''),end:String(e.end?.dateTime??e.end?.date??''),url:safe(e.htmlLink,'www.google.com')||safe(e.htmlLink,'calendar.google.com'),meetUrl:safe(e.hangoutLink,'meet.google.com'),conferenceStatus:String(e.conferenceData?.createRequest?.status?.statusCode??'')};}
export class GoogleCalendar {
 private busy=false;
 private generation=0;
 private reauthRequired=false;
 private refreshPending?:Promise<string>;
 private assertGeneration(generation:number){if(generation!==this.generation||this.busy)throw Error("Koneksi Google berubah. Operasi dihentikan.");}
 private access?:{token:string;expires:number};
 constructor(private file:string,private vault:Vault,private open:(url:string)=>Promise<unknown>,private request:typeof fetch=fetch){}
 status(){return {connected:existsSync(this.file),busy:this.busy,reauthRequired:this.reauthRequired};}
 private read():Credentials {if(!this.vault.available())throw Error('Penyimpanan terenkripsi OS tidak tersedia.');if(!existsSync(this.file))throw Error('Hubungkan Google Calendar dahulu.');return JSON.parse(this.vault.decrypt(readFileSync(this.file)));}
 private save(c:Credentials){if(!this.vault.available())throw Error('Penyimpanan terenkripsi OS tidak tersedia.');writeFileSync(this.file+'.tmp',this.vault.encrypt(JSON.stringify(c)),{mode:0o600});renameSync(this.file+'.tmp',this.file);}
 private async token(body:Record<string,string>,signal?:AbortSignal){signal?.throwIfAborted();const r=await this.request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000),redirect:'error'});if(!r.ok){let code='';try{code=String((await r.json()).error??'');}catch{}if(body.grant_type==='refresh_token'&&code==='invalid_grant')throw Error('Google OAuth invalid_grant: izin dicabut atau refresh token kedaluwarsa. Hubungkan ulang akun Google.');throw Error(`Google OAuth HTTP ${r.status}; coba lagi nanti atau periksa konfigurasi Google.`);}const d=await r.json();if(typeof d.access_token!=='string'||!Number.isFinite(Number(d.expires_in)))throw Error('Respons token Google tidak valid.');return d;}
 async connect(raw:string,signal?:AbortSignal,selected?:WorkspaceService[]){signal?.throwIfAborted();if(this.busy)throw Error('Login Google sedang berjalan.');if(!this.vault.available())throw Error('Penyimpanan terenkripsi OS tidak tersedia.');const client=parseClient(raw);this.busy=true;this.generation++;this.refreshPending=undefined;this.access=undefined;const state=randomBytes(32).toString('hex'),verifier=randomBytes(48).toString('base64url');const server=createServer();let timer:ReturnType<typeof setTimeout>|undefined;let cancel:(()=>void)|undefined;
 try {await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});const redirect=`http://127.0.0.1:${(server.address() as AddressInfo).port}/oauth/callback`;
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');url.search=new URLSearchParams({client_id:client.id,redirect_uri:redirect,response_type:'code',scope:workspaceScopes(selected??[]).join(' '),access_type:'offline',prompt:'consent',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString();
 signal?.throwIfAborted();const code=await new Promise<string>((resolve,reject)=>{cancel=()=>reject(Error("Login Google dibatalkan."));signal?.addEventListener("abort",cancel,{once:true});if(signal?.aborted){cancel();return;}timer=setTimeout(()=>reject(Error('Login Google timeout.')),180000);server.on('error',reject);server.on('request',(req,res)=>{const u=new URL(req.url??'/',redirect);res.setHeader('Content-Type','text/plain; charset=utf-8');res.setHeader('Cache-Control','no-store');if(req.method!=='GET'||u.pathname!=='/oauth/callback'||u.searchParams.get('state')!==state){res.statusCode=400;res.end('Invalid callback.');return;}const code=u.searchParams.get('code');if(!code||u.searchParams.has('error')){res.end('Login ditolak. Kembali ke ABUD.');reject(Error('Login Google dibatalkan.'));return;}res.end('Kode diterima. Kembali ke ABUD untuk hasil login.');resolve(code);});void this.open(url.href).catch(reject);});
 const d=await this.token({client_id:client.id,client_secret:client.secret,code,code_verifier:verifier,redirect_uri:redirect,grant_type:'authorization_code'},signal);signal?.throwIfAborted();if(typeof d.refresh_token!=='string')throw Error('Google tidak memberikan refresh token. Cabut akses lama lalu login ulang.');const requested=workspaceScopes(selected??[]);const granted=typeof d.scope==='string'?d.scope.split(/\s+/).filter((x:string)=>requested.includes(x)):selected?[]:requested;if(!granted.includes(requested[0]))throw Error('Izin Calendar tidak diberikan; koneksi lama dipertahankan.');this.save({client,refresh:d.refresh_token,scopes:granted});this.reauthRequired=false;this.access={token:d.access_token,expires:Date.now()+Number(d.expires_in)*1000};return this.status();
 }finally{if(cancel)signal?.removeEventListener("abort",cancel);if(timer)clearTimeout(timer);server.close();server.closeAllConnections();this.busy=false;}}
 async disconnect(){if(this.busy)throw Error('Login Google sedang berjalan.');if(existsSync(this.file))unlinkSync(this.file);this.generation++;this.refreshPending=undefined;this.access=undefined;this.reauthRequired=false;if(existsSync(this.file+'.tmp'))unlinkSync(this.file+'.tmp');return this.status();}
 private async bearer(signal?:AbortSignal){
  signal?.throwIfAborted();const generation=this.generation;this.assertGeneration(generation);
  const c=this.read();if(this.reauthRequired)throw Error('Izin Google tidak berlaku lagi. Hubungkan ulang akun Google.');
  if(this.access&&this.access.expires>Date.now()+60000)return this.access.token;
  if(!this.refreshPending){
   const pending=(async()=>{try{
    const d=await this.token({client_id:c.client.id,client_secret:c.client.secret,refresh_token:c.refresh,grant_type:'refresh_token'},signal);
    this.assertGeneration(generation);signal?.throwIfAborted();
    if(d.refresh_token||typeof d.scope==='string')this.save({...c,refresh:d.refresh_token||c.refresh,scopes:typeof d.scope==='string'?d.scope.split(/\s+/).filter((x:string)=>(c.scopes??workspaceScopes([])).includes(x)):c.scopes});
    this.access={token:d.access_token,expires:Date.now()+Number(d.expires_in)*1000};return this.access.token;
   }catch(e){if(generation===this.generation&&e instanceof Error&&e.message.startsWith('Google OAuth invalid_grant:')){this.reauthRequired=true;this.access=undefined;}throw e;}})();
   this.refreshPending=pending;void pending.finally(()=>{if(this.refreshPending===pending)this.refreshPending=undefined;}).catch(()=>{});
  }
  const token=await this.refreshPending;this.assertGeneration(generation);signal?.throwIfAborted();return token;
 }
 private async call(url:string,init:RequestInit={},signal?:AbortSignal,requiredScope?:string){const generation=this.generation;const token=await this.bearer(signal);this.assertGeneration(generation);signal?.throwIfAborted();if(requiredScope&&!(this.read().scopes??workspaceScopes([])).includes(requiredScope))throw Error("Izin layanan Google belum diberikan. Hubungkan ulang dengan layanan yang dipilih.");const r=await this.request(url,{...init,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000),redirect:'error'});this.assertGeneration(generation);signal?.throwIfAborted();if(!r.ok){if(r.status===401&&this.access?.token===token)this.access=undefined;throw Error(`${requiredScope?"Google Workspace":"Google Calendar"} HTTP ${r.status}. Periksa izin/kuota; untuk event baru cek Calendar sebelum mencoba ulang.`);}if(!requiredScope){const result=await r.json();this.assertGeneration(generation);signal?.throwIfAborted();return result;}const reader=r.body?.getReader();if(!reader)throw Error("Respons Google kosong.");const chunks:Uint8Array[]=[];let size=0;try{while(true){signal?.throwIfAborted();const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>512*1024)throw Error("Respons Google melebihi batas lokal.");chunks.push(next.value);}}finally{void reader.cancel().catch(()=>{});}this.assertGeneration(generation);signal?.throwIfAborted();return JSON.parse(Buffer.concat(chunks).toString("utf8"));}
 workspaceStatus(){const status=this.status();return {...status,services:status.connected?grantedServices(this.read().scopes??workspaceScopes([])):[]};}
 async workspace(input:WorkspaceInput,signal?:AbortSignal){const generation=this.generation;const plan=planWorkspace(input);const value=verifyWorkspaceResult(input,await executeWorkspace(plan,p=>{this.assertGeneration(generation);return this.call(p.url,p.init,signal,p.scope);},signal));if(input.operation==='gmailList'){
 const result=value as {messages?:{id?:string}[];nextPageToken?:string};const messages=Array.isArray(result.messages)?result.messages.slice(0,5):[];const items=await Promise.all(messages.map(async m=>{try{this.assertGeneration(generation);const p=gmailMetadataPlan(m.id);return gmailMetadata(await this.call(p.url,p.init,signal,p.scope));}catch{signal?.throwIfAborted();return {id:m.id,note:'Metadata tidak tersedia; baca berdasarkan ID.'};}}));this.assertGeneration(generation);signal?.throwIfAborted();return {messages:items,more:!!result.nextPageToken,query:input.query??'in:inbox',note:'Maksimal lima hasil. newer_than:1d berarti 24 jam terakhir.'};}return displayWorkspace(input,value);}
 async upcoming():Promise<{events:CalendarEvent[];more:boolean}>{const u=new URL(endpoint);u.search=new URLSearchParams({timeMin:new Date().toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'50'}).toString();const d=await this.call(u.href);const items:unknown[]=Array.isArray(d.items)?d.items:[];return {events:items.map(publicEvent),more:!!d.nextPageToken};}
 async availability(input:AvailabilityInput,signal?:AbortSignal){
 const now=Date.now(),w=availabilityWindow(input,now);signal?.throwIfAborted();const u=new URL(endpoint);
 u.search=new URLSearchParams({timeMin:new Date(w.start).toISOString(),timeMax:new Date(w.end).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'250',showDeleted:'false',fields:'nextPageToken,items(status,transparency,start,end)'}).toString();
 const d=await this.call(u.href,{},signal);signal?.throwIfAborted();return findAvailability(input,d,now);
 }
 async create(input:CalendarInput,signal?:AbortSignal){signal?.throwIfAborted();const body=makeEvent(input);const d=await this.call(endpoint+'?conferenceDataVersion=1&sendUpdates=none',{method:'POST',body:JSON.stringify(body)},signal);return publicEvent(d);}
}
