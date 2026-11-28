import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Electron can read app.asar, external Python/PowerShell cannot. Materialize
// bundled helpers only inside a fresh per-request directory, then clean up.
async function materialize(source:string,dir:string,name:string){
 const dest=join(dir,name);await writeFile(dest,await readFile(source),{flag:'wx'});return dest;
}
const sttErrors:Record<string,string>={
 dependency:'Faster Whisper atau dependency native gagal dimuat. Buka Settings > Skills > Siapkan Office & Voice.',
 model:'Model Whisper small tidak dapat dimuat dari cache. Jalankan Siapkan Office & Voice dengan koneksi internet.',
 audio:'Audio gagal didekode atau ditranskripsi. Uji mikrofon dan format audio, lalu coba lagi.',
};
export async function localTranscription(python:string,script:string,bytes:Uint8Array,mime:string,language:string,signal:AbortSignal,cachedOnly=false,vocabulary=""):Promise<string>{
 signal.throwIfAborted();
 const ext=({'audio/wav':'wav','audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'mp4'} as Record<string,string>)[mime];
 if(!ext)throw Error('Format audio lokal tidak didukung.');
 const dir=await mkdtemp(join(tmpdir(),'abud-stt-'));
 try {
  signal.throwIfAborted();
  const helper=await materialize(script,dir,'local_stt.py');
  const path=join(dir,`audio.${ext}`);await writeFile(path,bytes);
  const hint=vocabulary.trim().slice(0,500);
  const hintPath=join(dir,'vocabulary.txt');
  if(hint)await writeFile(hintPath,hint,{encoding:'utf8',flag:'wx'});
  signal.throwIfAborted();
  const raw=await new Promise<string>((resolve,reject)=>execFile(python,[helper,path,language,...(cachedOnly?['--cached-only']:[]),...(hint?['--vocabulary-file',hintPath]:[])],{signal,timeout:180000,maxBuffer:256*1024,windowsHide:true,encoding:'utf8'},(e,stdout)=>{
   if(!e){resolve(stdout);return;}
   reject(Error(signal.aborted?'Dibatalkan':e.code==='ENOENT'?'Python lokal tidak ditemukan. Jalankan Siapkan Office & Voice di Settings.':e.killed?'Faster Whisper melewati batas waktu 180 detik. Coba rekaman lebih pendek.':'Proses Faster Whisper gagal. Periksa Python dan dependency native melalui Siapkan Office & Voice.'));
  }));
  signal.throwIfAborted();
  let result:unknown;try{result=JSON.parse(raw);}catch{throw Error('Respons Faster Whisper tidak valid. Periksa instalasi lokal.');}
  if(!result||typeof result!=='object')throw Error('Respons Faster Whisper tidak valid.');
  const r=result as {text?:unknown;error?:unknown};
  if(typeof r.error==='string'&&Object.hasOwn(sttErrors,r.error))throw Error(sttErrors[r.error]);
  if(typeof r.text!=='string')throw Error('Respons Faster Whisper tidak valid.');
  if(!r.text.trim())throw Error('Tidak ada ucapan yang terdeteksi');
  return r.text.trim().slice(0,12000);
 } finally {await rm(dir,{recursive:true,force:true});}
}
export async function windowsSpeech(script:string,text:string,signal:AbortSignal):Promise<Uint8Array>{
 if(process.platform!=='win32')throw Error('Suara Windows lokal hanya tersedia di Windows.');
 signal.throwIfAborted();const dir=await mkdtemp(join(tmpdir(),'abud-tts-'));
 try{
  const helper=await materialize(script,dir,'local-tts.ps1');
  const input=join(dir,'text.txt'),out=join(dir,'voice.wav');await writeFile(input,text,'utf8');signal.throwIfAborted();
  await new Promise<void>((resolve,reject)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-File',helper,'-InputFile',input,'-OutputFile',out],{signal,timeout:90000,windowsHide:true},e=>e?reject(Error(signal.aborted?'Dibatalkan':'TTS lokal Windows gagal. Periksa voice Windows dan kebijakan PowerShell.')):resolve()));
  signal.throwIfAborted();return new Uint8Array(await readFile(out));
 }finally{await rm(dir,{recursive:true,force:true});}
}

/** Parse `say -v ?` output and choose an Indonesian voice (male names preferred when installed). */
export function pickMacVoice(listing:string,lang:'id'|'en'='id'):string|undefined{
 const rows=listing.split(/\r?\n/).map(l=>/^(.+?)\s+([a-z]{2}[_-][A-Z]{2})\s+#/.exec(l)).filter((m):m is RegExpExecArray=>!!m).map(m=>({name:m[1].trim(),locale:m[2].replace('-','_')}));
 const want=lang==='id'?/^id_ID$/:/^en_(US|GB|AU)$/;const pool=rows.filter(r=>want.test(r.locale));
 const male=/\b(Daniel|Alex|Fred|Aaron|Arthur|Rishi|Tom|Lee|Oliver|Ralph|Reed|Rocko|Eddy|Grandpa)\b/i;
 return (pool.find(r=>male.test(r.name))??pool.find(r=>!/\(Enhanced\)|\(Premium\)/.test(r.name))??pool[0])?.name;
}
let macVoiceCache:Promise<string|undefined>|undefined;
const macVoice=(lang:'id'|'en')=>{if(lang!=='id')return Promise.resolve(undefined);macVoiceCache??=new Promise(res=>execFile('/usr/bin/say',['-v','?'],{timeout:10000,maxBuffer:1<<20},(e,out)=>res(e?undefined:pickMacVoice(String(out),'id'))));return macVoiceCache;};
const looksEnglish=(t:string)=>{const w=t.toLowerCase().match(/[a-z']+/g)??[];if(w.length<4)return false;const en=w.filter(x=>/^(the|and|is|are|you|your|this|that|with|for|of|to|it|be|have|was|will|can|what|how)$/.test(x)).length;const id=w.filter(x=>/^(yang|dan|di|ke|dari|ini|itu|dengan|untuk|ada|tidak|bisa|sudah|akan|saya|gue|kamu|lu)$/.test(x)).length;return en>id*1.5&&en>=2;};

// macOS system voice, using local files and fixed executable paths, never a cloud provider.
export async function desktopSpeech(script:string,text:string,signal:AbortSignal):Promise<Uint8Array>{
 if(process.platform==='win32')return windowsSpeech(script,text,signal);
 if(process.platform!=='darwin')throw Error('Suara sistem lokal belum tersedia pada OS ini.');
 signal.throwIfAborted();const dir=await mkdtemp(join(tmpdir(),'abud-tts-'));
 const run=(exe:string,args:string[])=>new Promise<void>((resolve,reject)=>execFile(exe,args,{signal,timeout:90000,maxBuffer:65536},e=>e?reject(Error(signal.aborted?'Dibatalkan':'TTS lokal macOS gagal. Periksa suara sistem.')):resolve()));
 try{const input=join(dir,'text.txt'),aiff=join(dir,'voice.aiff'),wav=join(dir,'voice.wav');await writeFile(input,text,'utf8');signal.throwIfAborted();const voice=await macVoice(looksEnglish(text)?'en':'id');await run('/usr/bin/say',[...(voice?['-v',voice]:[]),'-f',input,'-o',aiff]);signal.throwIfAborted();await run('/usr/bin/afconvert',['-f','WAVE','-d','LEI16',aiff,wav]);signal.throwIfAborted();return new Uint8Array(await readFile(wav));}finally{await rm(dir,{recursive:true,force:true});}
}
