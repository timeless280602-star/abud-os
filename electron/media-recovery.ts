import { GroqCooldown } from './smart-router';
import { ProviderError } from './providers';

export type MediaService = 'groq-stt' | 'groq-vision' | 'fish-tts';
// Independent endpoints can have different limits. Never turn a local-only
// selection into a cloud request. Only retry read-only/synthesis operations.
export class MediaRecovery {
 private cooldowns = new Map<MediaService,GroqCooldown>();
 constructor(private fileFor:(service:MediaService)=>string,private clock=Date.now){}
 private cooldown(service:MediaService){let c=this.cooldowns.get(service);if(!c){c=new GroqCooldown(this.fileFor(service),this.clock);this.cooldowns.set(service,c);}return c;}
 async run<T>(service:MediaService,signal:AbortSignal,cloud:(()=>Promise<T>)|undefined,local:(()=>Promise<T>)|undefined,onFallback:()=>void=()=>{}):Promise<T>{
  signal.throwIfAborted();
  const c=this.cooldown(service);
  let reason:unknown;
  if(cloud&&!c.cooling()){
   try {const result=await cloud();signal.throwIfAborted();return result;}
   catch(e){signal.throwIfAborted();if(e instanceof ProviderError&&e.status===429)c.record(e.retryAfterMs);reason=e;
    if(!(e instanceof ProviderError&&[401,402,403,404,408,429,500,502,503,504].includes(e.status))&&!(e instanceof Error&&/koneksi gagal|waktu tunggu habis/i.test(e.message)))throw e;
   }
  }else if(cloud){reason=Error(`${service}: cooldown ${Math.ceil(c.remaining()/1000)} detik; tidak mengirim ulang ke cloud.`);}
  if(local){signal.throwIfAborted();onFallback();try{const result=await local();signal.throwIfAborted();return result;}catch(e){signal.throwIfAborted();throw Error(`${reason instanceof Error?reason.message+' ':''}Alternatif lokal gagal: ${e instanceof Error?e.message:'tidak tersedia'}`);}}
  throw reason??Error(`${service}: belum ada provider yang siap.`);
 }
}
