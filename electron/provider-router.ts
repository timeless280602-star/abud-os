export type Provider = "groq" | "jan" | "ollama" | "gemini";
export interface RouteConfig { chatProvider: "groq" | "jan" | "auto" | "gemini"; localBackend: "jan" | "ollama"; janModel: string; janPort: number; ollamaModel: string; geminiModel: string; localFallback: boolean; cloudFallback: boolean; }
export function localTarget(p: RouteConfig) { return p.localBackend === "ollama" ? {provider:"ollama" as const,port:11434,model:p.ollamaModel} : {provider:"jan" as const,port:p.janPort,model:p.janModel}; }
export function routes(p: RouteConfig, available:{groq:boolean;gemini:boolean}, groqCooling=false): Provider[] {
 const local = localTarget(p); const out: Provider[]=[];
 const addLocal=()=>{if(local.model && !(local.provider==="ollama"&&/(?:^|[-:])cloud(?:$|[-:])/i.test(local.model)))out.push(local.provider);}; const addGroq=()=>{if(available.groq&&!groqCooling)out.push("groq");};
 if(p.chatProvider==="gemini") {if(available.gemini&&p.geminiModel)out.push("gemini"); if(p.localFallback)addLocal();}
 else if(p.chatProvider==="jan") addLocal();
 else if(p.chatProvider==="auto") {addLocal(); if(p.cloudFallback)addGroq();}
 else {addGroq(); if(p.localFallback)addLocal();}
 return out;
}
export function canSwitch(error:unknown, emitted:boolean, round:number, aborted:boolean) {
 if(emitted||round!==0||aborted)return false;
 const status=(error as {status?:number}|null)?.status;
 if(typeof status==="number")return [401,403,404,408,429,500,502,503,504].includes(status);
 return error instanceof Error && /koneksi gagal|waktu tunggu habis/i.test(error.message);
}
