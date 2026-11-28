// ABUD defaults to local-only; explicitly confirmed free-tier chat/voice exceptions
// are enforced separately by the main-process dispatch.
export function freePreferences<T extends object>(p:T & {localFallback?:boolean}){return {...p,chatProvider:'auto' as const,localBackend:'ollama' as const,localFallback:p.localFallback??true,cloudFallback:false,localStt:true,localTts:true};}
export const paidProvider=(provider:string)=>['groq','fish','web','gemini','jan'].includes(provider);
export const freeTools=(name:string)=>name!=='web_research';
