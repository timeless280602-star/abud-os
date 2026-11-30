import { killTree } from './process-tree';
import {spawn,type ChildProcess} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {alarmWave} from './alarm-wave';
// Fixed PowerShell command, not generated from reminder text or model output.
const script="$ErrorActionPreference='Stop'; $p=[System.Media.SoundPlayer]::new($env:ABUD_ALARM_WAV); try { $p.Load(); $p.PlaySync() } finally { $p.Dispose() }";
const encoded=Buffer.from(script,'utf16le').toString('base64');
/** The fixed command that plays a WAV file on this OS, or undefined where ABUD has none (then the fallback beeps). */
export function alarmCommand(platform:NodeJS.Platform,wav:string,env:NodeJS.ProcessEnv=process.env):{exe:string;args:string[];env?:NodeJS.ProcessEnv}|undefined{
 if(platform==='win32')return {exe:join(env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),args:['-NoProfile','-NonInteractive','-EncodedCommand',encoded],env:{...env,ABUD_ALARM_WAV:wav}};
 // afplay ships with every macOS (Intel and Apple Silicon) and needs no permission.
 if(platform==='darwin')return {exe:'/usr/bin/afplay',args:[wav]};
 if(platform==='linux')return {exe:'paplay',args:[wav]};
 return undefined;
}
export class AlarmPlayer {
 private child:ChildProcess|undefined;
 constructor(private fallback:()=>void,private report:(e:unknown)=>void=console.error,private platform:NodeJS.Platform=process.platform){}
 stop(){const c=this.child;this.child=undefined;if(c&&!c.killed)killTree(c);}
 play(){
  this.stop();
  if(!alarmCommand(this.platform,'x')){this.fallback();return;}
  let folder:string|undefined;
  try{
   folder=mkdtempSync(join(tmpdir(),'abud-alarm-'));const wav=join(folder,'alarm.wav');writeFileSync(wav,alarmWave());
   const cmd=alarmCommand(this.platform,wav)!;
   const c=spawn(cmd.exe,cmd.args,{windowsHide:true,stdio:'ignore',env:cmd.env??process.env});
   this.child=c;
   const cleanup=()=>{if(folder){try{rmSync(folder,{recursive:true,force:true});}catch(e){this.report(e);}}};
   c.once('error',e=>{this.report(e);if(this.child===c){this.child=undefined;this.fallback();}});
   c.once('close',code=>{cleanup();if(this.child===c){this.child=undefined;if(code!==0){this.report(Error(`Alarm player exit ${code}`));this.fallback();}}});
  }catch(e){if(folder)try{rmSync(folder,{recursive:true,force:true});}catch{}this.report(e);this.fallback();}
 }
}
