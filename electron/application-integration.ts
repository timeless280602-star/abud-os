import {win32 as path, posix} from 'node:path';
export type AppId='discord'|'obs'|'spotify'|'chrome'|'edge'|'notepad'|'calculator';
export type AppRequest={kind:'list'|'help'|'invalid'}|{kind:'launch';id:AppId};
const names:Record<AppId,string>={discord:'Discord',obs:'OBS Studio',spotify:'Spotify',chrome:'Google Chrome',edge:'Microsoft Edge',notepad:'Notepad',calculator:'Calculator'};
const aliases:Record<string,AppId>={discord:'discord',obs:'obs','obs studio':'obs',spotify:'spotify',chrome:'chrome','google chrome':'chrome',edge:'edge','microsoft edge':'edge',notepad:'notepad',textedit:'notepad',calculator:'calculator',kalkulator:'calculator'};
export const appHelp=' /apps list — periksa aplikasi di lokasi instalasi standar\n /apps open <nama> — buka satu aplikasi terdaftar dengan izin Computer Use\nNama: Discord, OBS Studio, Spotify, Chrome, Edge, Notepad (TextEdit di Mac), Calculator. Tidak mencari seluruh disk atau menjalankan perintah shell.'.trim();
export function applicationCommand(raw:string):AppRequest|undefined{
 const t=raw.trim().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/i,'');
 if(/^\/apps(?:\s+help)?[.!?]?$/i.test(t))return {kind:'help'};
 if(/^(?:\/apps\s+list|cek aplikasi terpasang|daftar aplikasi terpasang)[.!?]?$/i.test(t))return {kind:'list'};
 const m=/^(?:\/apps\s+open|buka aplikasi|jalankan aplikasi)\s+([^\r\n]+)$/i.exec(t);
 if(!m)return /^\/apps(?:\s|$)/i.test(t)?{kind:'invalid'}:undefined;
 const key=m[1].trim().replace(/[.!?]$/,'').toLowerCase();
 return Object.hasOwn(aliases,key)?{kind:'launch',id:aliases[key]}:{kind:'invalid'};
}
type Env=Record<string,string|undefined>;
export type AppTarget={id:AppId;label:string;exe:string;cwd:string;args?:readonly string[]};
export type DiscoveryPort={file:(p:string)=>boolean;directories:(p:string)=>string[];real:(p:string)=>string};
const absolute=(s:string|undefined):s is string=>!!s&&/^[A-Za-z]:\\/.test(s)&&!/[\x00-\x1f<>:"|?*]/.test(s.slice(2));
const under=(root:string,p:string)=>{const rel=path.relative(root,p);return !!rel&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..\\');};
export function discoverApps(env:Env,port:DiscoveryPort):AppTarget[]{
 const result:AppTarget[]=[];
 const pf=[env.ProgramFiles??env.PROGRAMFILES,env['ProgramFiles(x86)']??env['PROGRAMFILES(X86)']].filter(absolute);
 const local=env.LOCALAPPDATA,roaming=env.APPDATA,sys=env.SystemRoot??env.SYSTEMROOT;
 const add=(id:AppId,root:string|undefined,rel:string,args?:readonly string[])=>{
  if(!absolute(root)||result.some(a=>a.id===id))return;
  try{const candidate=path.join(root,rel);if(!under(root,candidate)||!port.file(candidate))return;const actual=port.real(candidate),actualRoot=port.real(root);if(!under(actualRoot,actual)||path.basename(actual).toLowerCase()!==path.basename(candidate).toLowerCase())return;result.push({id,label:names[id],exe:actual,cwd:path.dirname(actual),...(args?{args}:{})});}catch{/* missing or inaccessible */}
 };
 if(absolute(local)){
  const base=path.join(local,'Discord');add('discord',base,'Update.exe',['--processStart','Discord.exe']);try{const dirs=port.directories(base);if(dirs.length<=64){const versions=dirs.filter(d=>/^app-\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(d)).sort((a,b)=>{const x=a.slice(4).split('.').map(Number),y=b.slice(4).split('.').map(Number);return y[0]-x[0]||y[1]-x[1]||y[2]-x[2];});for(const d of versions)add('discord',local,path.join('Discord',d,'Discord.exe'));}}catch{/* optional install */}
 }
 for(const root of pf){add('obs',root,'obs-studio\\bin\\64bit\\obs64.exe');add('chrome',root,'Google\\Chrome\\Application\\chrome.exe');add('edge',root,'Microsoft\\Edge\\Application\\msedge.exe');add('spotify',root,'Spotify\\Spotify.exe');}
 add('chrome',local,'Google\\Chrome\\Application\\chrome.exe');add('spotify',roaming,'Spotify\\Spotify.exe');add('notepad',sys,'System32\\notepad.exe');add('calculator',sys,'System32\\calc.exe');
 return result;
}
/** macOS: the same fixed list, as .app bundles in /Applications, ~/Applications or /System/Applications, opened with /usr/bin/open -a. */
export type MacDiscoveryPort={bundle:(p:string)=>boolean;real:(p:string)=>string};
const macNames:Partial<Record<AppId,string>>={notepad:'TextEdit'};
const macBundles:Record<AppId,string[]>={discord:['Discord.app'],obs:['OBS.app'],spotify:['Spotify.app'],chrome:['Google Chrome.app'],edge:['Microsoft Edge.app'],notepad:['TextEdit.app'],calculator:['Calculator.app']};
export function discoverMacApps(home:string|undefined,port:MacDiscoveryPort):AppTarget[]{
 const roots=['/Applications','/System/Applications',...(home&&/^\/[^\x00-\x1f]{1,300}$/.test(home)&&!home.includes('..')?[posix.join(home,'Applications')]:[])];
 const result:AppTarget[]=[];
 for(const id of Object.keys(macBundles) as AppId[]){
  for(const root of roots){
   if(result.some(a=>a.id===id))break;
   for(const b of macBundles[id]){
    try{const candidate=posix.join(root,b);if(!port.bundle(candidate))continue;const actual=port.real(candidate),rel=posix.relative(port.real(root),actual);if(!rel||rel.startsWith('..')||posix.isAbsolute(rel)||!actual.endsWith('.app'))continue;result.push({id,label:macNames[id]??names[id],exe:'/usr/bin/open',cwd:'/',args:['-a',actual]});break;}catch{/* missing or inaccessible */}
   }
  }
 }
 return result;
}
export function applicationReport(targets:AppTarget[],mac=false):string{
 return Object.keys(names).map(id=>`${(mac&&macNames[id as AppId])||names[id as AppId]} — ${targets.some(t=>t.id===id)?'ditemukan':'tidak ditemukan di lokasi standar'}`).join('\n')+(mac?'\nHanya memeriksa /Applications, ~/Applications dan /System/Applications, bukan seluruh disk.':'\nTidak memeriksa Microsoft Store atau seluruh disk.')+' Ditemukan bukan berarti sedang berjalan.';
}
export type AppPort={guard:()=>void;discover:()=>AppTarget[];approve:(t:AppTarget)=>Promise<boolean>;launch:(t:AppTarget)=>Promise<void>;verify?:(t:AppTarget)=>Promise<boolean>};
export async function launchApplication(id:AppId,port:AppPort):Promise<string>{
 port.guard();const target=port.discover().find(t=>t.id===id);port.guard();
 if(!target)return `${names[id]} tidak ditemukan di lokasi instalasi standar.`;
 if(!await port.approve(target)){port.guard();return 'Pembukaan aplikasi dibatalkan.';}
 port.guard();const current=port.discover().find(t=>t.id===id);port.guard();
 if(!current||current.exe!==target.exe||current.cwd!==target.cwd||JSON.stringify(current.args??[])!==JSON.stringify(target.args??[]))throw Error('Lokasi aplikasi berubah; ulangi permintaan setelah memeriksa instalasi.');
 await port.launch(current);port.guard();if(id==='discord'&&port.verify){let visible=false;try{visible=await port.verify(current);}catch{port.guard();}port.guard();return visible?'Jendela Discord terdeteksi dan permintaan fokus dikirim. Kesiapan login belum diverifikasi.':'Discord belum menampilkan jendela yang terverifikasi. Periksa tray atau jalankan Discord secara manual; ABUD tidak akan mengulang otomatis.';}return `Permintaan membuka ${target.label} diterima ${current.exe==='/usr/bin/open'?'macOS':'Windows'}. Jendela dan kesiapan aplikasi belum diverifikasi.`;
}
