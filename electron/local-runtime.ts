import { spawn, type ChildProcess } from 'node:child_process';
import { statSync } from 'node:fs';
import { win32 } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

type Probe = 'ready' | 'closed' | 'unknown';
export function ollamaPaths(env:NodeJS.ProcessEnv,platform:string):string[]{
 if(platform==='darwin')return ['/Applications/Ollama.app/Contents/Resources/ollama','/opt/homebrew/bin/ollama','/usr/local/bin/ollama'];
 if(platform!=='win32')return [];
 return [env.LOCALAPPDATA&&win32.join(env.LOCALAPPDATA,'Programs','Ollama','ollama.exe'),env.ProgramFiles&&win32.join(env.ProgramFiles,'Ollama','ollama.exe')].filter((p):p is string=>!!p&&win32.isAbsolute(p)&&/^[a-z]:\\/i.test(p));
}
export function wingetPath(env:NodeJS.ProcessEnv,platform:string):string|undefined{
 if(platform!=='win32'||!env.LOCALAPPDATA||!/^[a-z]:\\/i.test(env.LOCALAPPDATA))return;
 return win32.join(env.LOCALAPPDATA,'Microsoft','WindowsApps','winget.exe');
}
export const OLLAMA_INSTALL_ARGS=['install','--id','Ollama.Ollama','--exact','--source','winget','--silent','--disable-interactivity','--accept-package-agreements','--accept-source-agreements'] as const;
export async function probeOllama(signal:AbortSignal,transport:typeof fetch=fetch):Promise<Probe>{
 try{
  const r=await transport('http://127.0.0.1:11434/api/tags',{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(700)])});
  if(!r.ok){await r.body?.cancel();return 'unknown';}
  const data=await r.json();return Array.isArray(data?.models)?'ready':'unknown';
 }catch(e){signal.throwIfAborted();return (e as {cause?:{code?:string}})?.cause?.code==='ECONNREFUSED'?'closed':'unknown';}
}
interface RuntimeDeps {probe:(signal:AbortSignal)=>Promise<Probe>;find:()=>string|undefined;launch:(exe:string)=>void;stop:()=>void;wait:(signal:AbortSignal)=>Promise<void>;now:()=>number;}
export class LocalRuntime {
 private lastAttempt=-Infinity;
 private issue='Ollama belum diperiksa.';
 private missing=false;
 missingInstall(){return this.missing;}
 diagnostic(){return this.issue;}
 constructor(private d:RuntimeDeps){}
 async ensure(signal:AbortSignal,manualRetry=false):Promise<boolean>{
  signal.throwIfAborted();
  this.missing=false;
  let state=await this.d.probe(signal);
  // A slow or busy server is not permission to spawn another instance.
  if(state==='unknown'){await this.d.wait(signal);state=await this.d.probe(signal);}
  if(state==='ready'){this.issue='Ollama siap.';return true;}
  if(state!=='closed'){this.issue='Port 11434 tidak menjawab sebagai Ollama. Buka aplikasi Ollama resmi dan periksa konflik port.';return false;}
  const exe=this.d.find();
  if(!exe){this.missing=true;this.issue='Ollama tidak ditemukan di lokasi instalasi standar. Instal atau buka Ollama resmi, lalu klik Siapkan AI lokal.';return false;}
  if(!manualRetry&&this.d.now()-this.lastAttempt<60000){this.issue='Startup baru saja gagal. Klik Siapkan AI lokal untuk mencoba ulang.';return false;}
  signal.throwIfAborted();this.lastAttempt=this.d.now();
  try{
   this.d.launch(exe);
   for(let i=0;i<30;i++){await this.d.wait(signal);signal.throwIfAborted();if(await this.d.probe(signal)==='ready'){this.issue='Ollama siap.';return true;}}
   this.d.stop();this.issue='Ollama belum siap setelah menunggu startup. Buka aplikasi Ollama resmi lalu coba lagi.';return false;
  }catch(e){this.d.stop();signal.throwIfAborted();this.issue='Ollama gagal diluncurkan. Buka aplikasi Ollama resmi lalu coba lagi.';return false;}
 }
 stop(){this.d.stop();}
}
export function createLocalRuntime(){
 let owned:ChildProcess|undefined;
 return new LocalRuntime({probe:probeOllama,find:()=>ollamaPaths(process.env,process.platform).find(p=>{try{return statSync(p).isFile();}catch{return false;}}),
  launch:exe=>{
   if(owned)throw Error('Ollama startup already active');
   const child=spawn(exe,['serve'],{shell:false,windowsHide:true,stdio:'ignore',env:{...process.env,OLLAMA_HOST:'127.0.0.1:11434',OLLAMA_NO_CLOUD:'1'}});
   owned=child;const clear=()=>{if(owned===child)owned=undefined;};child.once('exit',clear);child.once('error',clear);
  },stop:()=>{const child=owned;owned=undefined;if(child)try{child.kill();}catch{/* already exited */}},wait:signal=>delay(1000,undefined,{signal}),now:Date.now});
}
