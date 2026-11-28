// Fixed service registry. No arbitrary URL, method or authorization header from UI/model.
const auth='https://www.googleapis.com/auth/';
export const workspaceServices=['gmail','calendar','drive','docs','sheets','slides','meet','tasks','contacts','youtube'] as const;
export type WorkspaceService=typeof workspaceServices[number];
const scopes:Record<WorkspaceService,string[]>={gmail:[auth+'gmail.readonly',auth+'gmail.compose'],calendar:[auth+'calendar.events'],drive:[auth+'drive.file'],docs:[auth+'drive.file'],sheets:[auth+'drive.file'],slides:[auth+'drive.file'],meet:[auth+'meetings.space.created'],tasks:[auth+'tasks'],contacts:[auth+'contacts.readonly'],youtube:[auth+'youtube.readonly']};
export function workspaceScopes(selected:readonly WorkspaceService[]){if(!Array.isArray(selected)||selected.some(s=>!workspaceServices.includes(s)))throw Error('Layanan Google tidak valid.');return [...new Set(['calendar' as const,...selected as readonly WorkspaceService[]].flatMap(s=>scopes[s]))];}
export function grantedServices(granted:readonly string[]){return workspaceServices.filter(s=>scopes[s].every(x=>granted.includes(x)));}
export const workspaceOperations=['gmailList','gmailRead','gmailDraft','gmailSend','calendarList','driveList','docsCreate','sheetsCreate','slidesCreate','meetCreate','tasksList','tasksCreate','contactsList','youtubeList'] as const;
export type WorkspaceOperation=typeof workspaceOperations[number];
export type WorkspaceInput={operation:WorkspaceOperation;query?:string;id?:string;title?:string;body?:string;to?:string};
export type WorkspacePlan={service:WorkspaceService;scope:string;write:boolean;url:string;init:RequestInit;next?:(data:Record<string,unknown>)=>WorkspacePlan};
const text=(s:unknown,max:number,required=true)=>{if(typeof s!=='string'||s.length>max||required&&!s.trim()||/\x00/.test(s))throw Error('Input Google tidak valid.');return s;};
const id=(s:unknown)=>{const v=text(s,256);if(v==='.'||v==='..'||!/^[A-Za-z0-9_.@-]+$/.test(v))throw Error('ID Google tidak valid.');return encodeURIComponent(v);};
const params=(p:Record<string,string>)=>'?'+new URLSearchParams(p).toString();
const api=(service:WorkspaceService,scope:string,url:string,body?:unknown,method='POST'):WorkspacePlan=>({service,scope:auth+scope,write:body!==undefined,url,init:body===undefined?{}:{method,body:JSON.stringify(body)}});
const title=(i:WorkspaceInput)=>text(i.title,160).trim();
function sheetRows(raw:string):(string|number|boolean)[][] {const r:unknown=JSON.parse(text(raw,50000));if(!Array.isArray(r)||!r.length||r.length>200||r.some(row=>!Array.isArray(row)||!row.length||row.length>30||row.some((v:unknown)=>!(typeof v==='string'&&v.length<=2000&&!/\x00/.test(v)||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'))))throw Error('Isi Sheets harus JSON array baris, maksimal 200 x 30.');return r;}
function slideItems(raw:string):{title:string;body:string}[]{const r:unknown=JSON.parse(text(raw,50000));if(!Array.isArray(r)||!r.length||r.length>15)throw Error('Isi Slides harus JSON array 1–15 slide.');return r.map(v=>{if(!v||typeof v!=='object'||Object.keys(v).sort().join(',')!=='body,title')throw Error('Slide membutuhkan title dan body.');return {title:text(v.title,140),body:text(v.body,1800)};});}
export function workspaceConfirmation(i:WorkspaceInput){const p=planWorkspace(i);return i.operation==='gmailSend'?{message:'Kirim email ini sekarang?',detail:`Tujuan: ${i.to}\nSubjek: ${i.title}\n\n${i.body}\n\nEmail yang terkirim tidak bisa dibatalkan oleh ABUD.`}:{message:'Jalankan perubahan di akun Google?',detail:`Layanan: ${p.service}\nOperasi: ${i.operation}\n${i.title??''}\n${i.to??''}\n${i.body?'Isi: '+i.body.length+' karakter':''}`};}

export function planWorkspace(i:WorkspaceInput):WorkspacePlan {
 const g='https://gmail.googleapis.com/gmail/v1/users/me',d='https://www.googleapis.com/drive/v3',t='https://tasks.googleapis.com/tasks/v1';
 switch(i.operation){
 case 'gmailList':return api('gmail','gmail.readonly',g+'/messages'+params({maxResults:'5',q:i.query===undefined?'in:inbox':text(i.query,300,false),fields:'messages(id,threadId),nextPageToken'}));
 case 'gmailRead':return api('gmail','gmail.readonly',g+'/messages/'+id(i.id)+params({format:'full',fields:'id,snippet,payload(mimeType,headers,body(data),parts(mimeType,body(data)))'}));
 case 'gmailDraft':case 'gmailSend':{const to=text(i.to,254);if(!/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(to))throw Error('Alamat email tidak valid.');const subject=title(i);if(/[\r\n]/.test(subject))throw Error('Subjek tidak valid.');const body=text(i.body,i.operation==='gmailSend'?4000:20000);const raw=Buffer.from(`To: ${to}\r\nSubject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}`).toString('base64url');return i.operation==='gmailSend'?api('gmail','gmail.compose',g+'/messages/send',{raw}):api('gmail','gmail.compose',g+'/drafts',{message:{raw}});}
 case 'calendarList':{const now=new Date();const start=new Date(now);const end=new Date(now);const q=i.query??'upcoming';if(!['upcoming','today','tomorrow'].includes(q))throw Error('Rentang agenda tidak valid.');if(q!=='upcoming'){start.setHours(0,0,0,0);if(q==='tomorrow')start.setDate(start.getDate()+1);end.setTime(start.getTime());end.setDate(end.getDate()+1);}return api('calendar','calendar.events','https://www.googleapis.com/calendar/v3/calendars/primary/events'+params({timeMin:start.toISOString(),...(q==='upcoming'?{}:{timeMax:end.toISOString()}),singleEvents:'true',orderBy:'startTime',maxResults:'30',fields:'items(id,summary,start,end,htmlLink),nextPageToken'}));}
 case 'driveList':return api('drive','drive.file',d+'/files'+params({q:'trashed = false',pageSize:'30',fields:'nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime)'}));
 case 'docsCreate':{const content=i.body===undefined?'':text(i.body,50000,false);const p=api('docs','drive.file','https://docs.googleapis.com/v1/documents',{title:title(i)});if(content)p.next=x=>api('docs','drive.file','https://docs.googleapis.com/v1/documents/'+id(x.documentId)+':batchUpdate',{requests:[{insertText:{location:{index:1},text:content}}]});return p;}
 case 'sheetsCreate':{const rows=i.body?sheetRows(i.body):undefined;const p=api('sheets','drive.file','https://sheets.googleapis.com/v4/spreadsheets',{properties:{title:title(i)},sheets:[{properties:{title:'Data'}}]});if(rows)p.next=x=>api('sheets','drive.file','https://sheets.googleapis.com/v4/spreadsheets/'+id(x.spreadsheetId)+'/values/Data!A1?valueInputOption=RAW',{majorDimension:'ROWS',values:rows},'PUT');return p;}
 case 'slidesCreate':{const slides=i.body?slideItems(i.body):undefined;const p=api('slides','drive.file','https://slides.googleapis.com/v1/presentations',{title:title(i)});if(slides)p.next=x=>api('slides','drive.file','https://slides.googleapis.com/v1/presentations/'+id(x.presentationId)+':batchUpdate',{requests:slides.flatMap((slide,n)=>{const page='abud_page_'+n,heading='abud_title_'+n,body='abud_body_'+n;return [{createSlide:{objectId:page,slideLayoutReference:{predefinedLayout:'TITLE_AND_BODY'},placeholderIdMappings:[{layoutPlaceholder:{type:'TITLE',index:0},objectId:heading},{layoutPlaceholder:{type:'BODY',index:0},objectId:body}]}},{insertText:{objectId:heading,text:slide.title}},{insertText:{objectId:body,text:slide.body}}];})});return p;}
 case 'meetCreate':return api('meet','meetings.space.created','https://meet.googleapis.com/v2/spaces',{});
 case 'tasksList':return api('tasks','tasks',i.id?t+'/lists/'+id(i.id)+'/tasks'+params({maxResults:'30',showCompleted:'false',showHidden:'false'}):t+'/users/@me/lists'+params({maxResults:'30'}));
 case 'tasksCreate':return api('tasks','tasks',t+'/lists/'+id(i.id)+'/tasks',{title:title(i),...(i.body?{notes:text(i.body,8000)}:{})});
 case 'contactsList':return api('contacts','contacts.readonly','https://people.googleapis.com/v1/people/me/connections'+params({pageSize:'30',personFields:'names,emailAddresses,phoneNumbers'}));
 case 'youtubeList':return api('youtube','youtube.readonly','https://www.googleapis.com/youtube/v3/channels'+params({part:'snippet,statistics',mine:'true',maxResults:'10'}));
 default:throw Error('Operasi Google tidak didukung.');
 }
}
export function displayWorkspace(input:WorkspaceInput,value:unknown){
 if(input.operation!=='gmailRead'||!value||typeof value!=='object')return value;
 const v=value as {id?:string;snippet?:string;payload?:{mimeType?:string;headers?:{name?:string;value?:string}[];body?:{data?:string};parts?:{mimeType?:string;body?:{data?:string}}[]}};const p=v.payload;
 const plain=p?.mimeType==='text/plain'?p.body?.data:p?.parts?.find(x=>x.mimeType==='text/plain')?.body?.data;
 return {id:v.id,headers:(p?.headers??[]).filter(h=>['from','to','subject','date'].includes(String(h.name).toLowerCase())).map(h=>({name:h.name,value:String(h.value??'').slice(0,1000)})),text:typeof plain==='string'?Buffer.from(plain,'base64url').toString('utf8').slice(0,24000):String(v.snippet??'').slice(0,5000),note:plain?'Cuplikan plain text, tanpa lampiran.':'Isi plain text tidak tersedia; menampilkan snippet saja.'};
}
export async function executeWorkspace(plan:WorkspacePlan,call:(p:WorkspacePlan)=>Promise<unknown>,signal?:AbortSignal){signal?.throwIfAborted();const result=await call(plan);signal?.throwIfAborted();if(!result||typeof result!=='object'||Array.isArray(result))throw Error('Respons Google tidak valid.');if(!plan.next)return result;try{const next=plan.next(result as Record<string,unknown>);const written=await call(next);signal?.throwIfAborted();if(!written||typeof written!=='object'||Array.isArray(written))throw Error('Respons pengisian tidak valid.');return {...result,contentWritten:true};}catch{throw Error('Dokumen awal mungkin sudah dibuat, tetapi pengisian isi gagal atau dibatalkan. Periksa Drive sebelum mencoba ulang.');}}

export function verifyWorkspaceResult(input:WorkspaceInput,value:unknown){
 const key:Partial<Record<WorkspaceOperation,string>>={gmailDraft:'id',gmailSend:'id',docsCreate:'documentId',sheetsCreate:'spreadsheetId',slidesCreate:'presentationId',meetCreate:'name',tasksCreate:'id'};const k=key[input.operation];if(k&&(!value||typeof value!=='object'||typeof (value as Record<string,unknown>)[k]!=='string'||!(value as Record<string,string>)[k].trim()))throw Error('Respons perubahan Google belum terverifikasi. Periksa layanan terkait sebelum mencoba ulang.');return value;
}

export function gmailMetadataPlan(messageId:unknown){return api('gmail','gmail.readonly','https://gmail.googleapis.com/gmail/v1/users/me/messages/'+id(messageId)+params({format:'metadata',fields:'id,snippet,labelIds,payload(headers)'}));}
// Decode only text entities. Never interpret the result as HTML.
export function decodeGoogleText(value:string):string {
 const named:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
 return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(original,entity:string)=>{
  const e=entity.toLowerCase();if(e[0]!=='#')return named[e]??original;
  const n=e.startsWith('#x')?parseInt(e.slice(2),16):Number(e.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):original;
 });
}
export function formatWorkspaceConversation(input:WorkspaceInput,value:unknown):string|undefined {
 if(input.operation!=='gmailList'||!value||typeof value!=='object'||!Array.isArray((value as {messages?:unknown}).messages))return;
 const v=value as {messages:{id?:string;headers?:{name?:string;value?:string}[];snippet?:string;note?:string}[];more?:boolean};
 if(!v.messages.length)return 'Bos, tidak ada email yang cocok dengan pencarian ini.';
 const clean=(s:unknown,max:number)=>String(s??'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
 const rows=v.messages.slice(0,5).map((m,i)=>{
  const header=(name:string)=>clean(m.headers?.find(h=>String(h.name).toLowerCase()===name)?.value,240);
  const subject=header('subject')||'(Tanpa subjek / metadata tidak tersedia)';
  const from=header('from')||'Pengirim tidak tersedia';
  const snippet=clean(m.snippet,300)||clean(m.note,200);
  return (i+1)+'. '+subject+'\n   Dari: '+from+(snippet?'\n   '+snippet:'')+(m.id?'\n   ID: '+clean(m.id,256):'');
 });
 return 'Siap, Bos. Gw menemukan '+rows.length+' email yang cocok.\n\n'+rows.join('\n\n')+(v.more?'\n\nMasih ada hasil lainnya.':'')+(/\bnewer_than:1d\b/.test(input.query??'')?'\nFilter waktu: 24 jam terakhir.':'');
}
export function gmailMetadata(value:unknown){const v=value as {id?:string;snippet?:string;payload?:{headers?:{name?:string;value?:string}[]}};return {id:v.id,labelIds:Array.isArray((v as {labelIds?:unknown}).labelIds)?((v as {labelIds:unknown[]}).labelIds.filter(x=>typeof x==='string').slice(0,20) as string[]):[],headers:(v.payload?.headers??[]).filter(h=>['from','subject','date'].includes(String(h.name).toLowerCase())).map(h=>({name:h.name,value:decodeGoogleText(String(h.value??'')).slice(0,500)})),snippet:decodeGoogleText(String(v.snippet??'')).slice(0,1000)};}
