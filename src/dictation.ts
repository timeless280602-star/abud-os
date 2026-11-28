// Preserve an existing draft on overflow. Dictation never submits a message.
export function appendDictation(previous:string,transcript:string):string {
 const value=transcript.trim();
 if(!value)return previous;
 const combined=previous.trimEnd()+(previous.trim()?" ":"")+value;
 return combined.length<=12000?combined:previous;
}
