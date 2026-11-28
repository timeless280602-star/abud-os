// Fish engine is restricted to the selected, consented profile.
import { synthesize, transcribe } from "./providers";
export const FREE_FISH_MODEL = "s2.1-pro-free";
export const ORIGINAL_FISH_MODEL = "drama-3";
export type FishVoiceProfile = "pending" | "original" | "free";
export function fishProfileSpeech(profile:FishVoiceProfile,key:string,voiceId:string,text:string,signal:AbortSignal){
  if(!key || !voiceId.trim()) throw Error("Isi Fish API key dan Voice ID lama di Settings.");
  return synthesize(key,profile==="original"?ORIGINAL_FISH_MODEL:FREE_FISH_MODEL,voiceId,text,signal);
}
export function fishFreeSpeech(key:string,voiceId:string,text:string,signal:AbortSignal){
  return fishProfileSpeech("free",key,voiceId,text,signal);
}
// Groq's account tier cannot be verified through its inference API. The
// user must explicitly attest Free tier, and changing its key requires consent again.
export function groqFreeSpeech(allowed:boolean,key:string,model:string,bytes:Uint8Array,mime:string,signal:AbortSignal,vocabulary:string,language:"auto"|"id"|"en"|"ar"){
  if(!allowed || !key) throw Error("Groq Whisper membutuhkan akun Free tier yang dikonfirmasi.");
  if(!["whisper-large-v3","whisper-large-v3-turbo"].includes(model)) throw Error("Model Whisper tidak diizinkan.");
  return transcribe(key,model,bytes,mime,signal,vocabulary,language);
}
