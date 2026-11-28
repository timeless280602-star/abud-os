// Session-only, desktop-created operations. Never expose callbacks as model tools.
type Entry = {label:string; reverse:()=>boolean};
export class UndoHistory {
 private entries:Entry[]=[];
 record(label:string,reverse:()=>boolean){
  this.entries.push({label:label.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,160),reverse});
  if(this.entries.length>10)this.entries.shift();
 }
 peek(){return this.entries.at(-1);}
 clear(){this.entries=[];}
 undo(entry:Entry){
  if(this.peek()!==entry)return false;
  // A stale entry is discarded, not silently replaced with an older action.
  const result=entry.reverse();
  this.entries.pop();
  return result;
 }
}
export function undoCommand(text:string){return /^(?:\/undo|undo|batalkan tindakan terakhir|urungkan tindakan terakhir)[.!?]?$/i.test(text.trim());}
