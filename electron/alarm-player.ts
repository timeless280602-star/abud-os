import {spawn,type ChildProcess} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {alarmWave} from './alarm-wave';
// Fixed PowerShell command, not generated from reminder text or model output.
const script="$ErrorActionPreference='Stop'; $p=[System.Media.SoundPlayer]::new($env:ABUD_ALARM_WAV); try { $p.Load(); $p.PlaySync() } finally { $p.Dispose() }";
const encoded=Buffer.from(script,'utf16le').toString('base64');
export class AlarmPlayer {
 private child:ChildProcess|undefined;
 constructor(private fallback:()=>void,private report:(e:unknown)=>void=console.error){}
 stop(){const c=this.child;this.child=undefined;if(c&&!c.killed)c.kill();}
 play(){
  this.stop();
  if(process.platform!=='win32'){this.fallback();return;}
  let folder:string|undefined;
  try{
   folder=mkdtempSync(join(tmpdir(),'abud-alarm-'));const wav=join(folder,'alarm.wav');writeFileSync(wav,alarmWave());
   const exe=join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
   const c=spawn(exe,['-NoProfile','-NonInteractive','-EncodedCommand',encoded],{windowsHide:true,stdio:'ignore',env:{...process.env,ABUD_ALARM_WAV:wav}});
   this.child=c;
   const cleanup=()=>{if(folder){try{rmSync(folder,{recursive:true,force:true});}catch(e){this.report(e);}}};
   c.once('error',e=>{this.report(e);if(this.child===c){this.child=undefined;this.fallback();}});
   c.once('close',code=>{cleanup();if(this.child===c){this.child=undefined;if(code!==0){this.report(Error(`Alarm player exit ${code}`));this.fallback();}}});
  }catch(e){if(folder)try{rmSync(folder,{recursive:true,force:true});}catch{}this.report(e);this.fallback();}
 }
}
