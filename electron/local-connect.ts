import { createHash } from 'node:crypto';
import { openSync, closeSync, fstatSync, readSync, writeFileSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
export const FILE_LIMIT=8*1024*1024;
export const SHARE_TTL=5*60*1000;
/** A paired device is trusted: a file shared from the PC stays available this long. */
export const TRUSTED_SHARE_TTL=24*60*60*1000;
export type SharedFile={name:string;size:number;base64:string;sha256:string};
export type TransferMeta={name:string;size:number;sha256:string;expires:number};
function fileName(name:string){
 if(typeof name!=='string'||name.length>180||! /^[\p{L}\p{N}_ -][\p{L}\p{N}_. ()-]*\.(png|jpe?g|pdf|docx|xlsx|pptx|txt|csv)$/iu.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)||name.includes('..'))throw Error('Nama atau format file tidak didukung.');
 return name;
}
export function digest(bytes:Uint8Array){return createHash('sha256').update(bytes).digest('hex');}
export function makeShared(name:string,bytes:Uint8Array):SharedFile{
 fileName(name);if(bytes.length<1||bytes.length>FILE_LIMIT)throw Error('File harus 1 byte sampai 8 MiB.');
 return {name,size:bytes.length,base64:Buffer.from(bytes).toString('base64'),sha256:digest(bytes)};
}
export function decodeShared(input:SharedFile){
 fileName(input.name);if(!Number.isInteger(input.size)||input.size<1||input.size>FILE_LIMIT||typeof input.base64!=='string'||input.base64.length!==4*Math.ceil(input.size/3)||!/^[a-f0-9]{64}$/.test(input.sha256))throw Error('Metadata file tidak valid.');
 const bytes=Buffer.from(input.base64,'base64');if(bytes.length!==input.size||bytes.toString('base64')!==input.base64||digest(bytes)!==input.sha256){bytes.fill(0);throw Error('Integritas file tidak cocok.');}return bytes;
}
export function readSelected(path:string,name:string){
 if(!statSync(path).isFile())throw Error('Bukan file biasa.');
 const fd=openSync(path,'r');let bytes:Buffer|undefined;
 try{const info=fstatSync(fd);if(!info.isFile()||info.size<1||info.size>FILE_LIMIT)throw Error('File maksimal 8 MiB.');bytes=Buffer.alloc(info.size+1);let n=0;while(n<bytes.length){const read=readSync(fd,bytes,n,bytes.length-n,null);if(!read)break;n+=read;}if(n!==info.size)throw Error('Ukuran file berubah saat dibaca.');return makeShared(name,bytes.subarray(0,n));}finally{bytes?.fill(0);closeSync(fd);}
}
type Entry={file:SharedFile;expires:number};
export class LocalConnect{
 private outgoing?:Entry;private incoming?:Entry;private armedUntil=0;
 constructor(private now=()=>Date.now()){}
 clear(){this.outgoing=undefined;this.clearIncoming();}
 clearOutgoing(){this.outgoing=undefined;}
 clearIncoming(){this.incoming=undefined;this.armedUntil=0;}
 expire(){const now=this.now();if(this.outgoing&&this.outgoing.expires<=now)this.clearOutgoing();if(this.incoming&&this.incoming.expires<=now)this.clearIncoming();if(this.armedUntil<=now)this.armedUntil=0;}
 private meta(e?:Entry):TransferMeta|null{return e?{name:e.file.name,size:e.file.size,sha256:e.file.sha256,expires:e.expires}:null;}
 status(){this.expire();return {outgoing:this.meta(this.outgoing),incoming:this.meta(this.incoming),armedUntil:this.armedUntil};}
 share(file:SharedFile,trusted=false){this.outgoing={file:{...file},expires:this.now()+(trusted?TRUSTED_SHARE_TTL:SHARE_TTL)};return this.meta(this.outgoing)!;}
 download(){this.expire();if(!this.outgoing)throw Error('Tidak ada file aktif. Bagikan dari PC dahulu.');return {...this.outgoing.file};}
 arm(){this.expire();if(this.incoming)throw Error('Simpan atau buang file yang menunggu dahulu.');this.armedUntil=this.now()+SHARE_TTL;return this.armedUntil;}
 receive(input:SharedFile){this.expire();if(!this.armedUntil||this.incoming)throw Error('PC belum mengizinkan penerimaan file.');const bytes=decodeShared(input);bytes.fill(0);this.armedUntil=0;this.incoming={file:{...input},expires:this.now()+SHARE_TTL};return this.meta(this.incoming)!;}
 /** From a paired (trusted) device: verify and write straight into dir under a name that never overwrites. */
 receiveTrusted(input:SharedFile,dir:string){const bytes=decodeShared(input);try{mkdirSync(dir,{recursive:true});const ext=extname(input.name),stem=basename(input.name,ext);let path=join(dir,input.name);for(let i=2;existsSync(path);i++){if(i>999)throw Error('Terlalu banyak file dengan nama sama.');path=join(dir,`${stem} (${i})${ext}`);}writeFileSync(path,bytes,{flag:'wx',mode:0o600});return {name:basename(path),size:input.size,path};}finally{bytes.fill(0);}}
 pending(){this.expire();return this.incoming;}
 save(expected:Entry,path:string){this.expire();if(this.incoming!==expected)throw Error('File tidak lagi tersedia.');const bytes=decodeShared(expected.file);try{writeFileSync(path,bytes,{flag:'wx',mode:0o600});this.clearIncoming();}finally{bytes.fill(0);}}
}
