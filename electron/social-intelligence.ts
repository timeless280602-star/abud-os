import {validateSearch,runWebSearch} from './web-search';
import type {InternetPort} from './internet-intelligence';
const platforms={reddit:'reddit.com',tiktok:'tiktok.com',instagram:'instagram.com',facebook:'facebook.com',x:'x.com',linkedin:'linkedin.com'} as const;
export type SocialPlatform=keyof typeof platforms;
export type SocialCommand={kind:'help'|'invalid'}|{kind:'search'|'browser';platform:SocialPlatform;query:string};
export const socialHelp='/social search <reddit|tiktok|instagram|facebook|x|linkedin> <topik> — cari hasil indeks web publik.\n/social browser <platform> <topik> — buka Google Search di Chrome normal (tab sesuai profil aktif).\nBud, cari konten publik di TikTok FiveM — pencarian indeks.\nHanya judul, link dan cuplikan terindeks; bukan isi feed, tren real-time, atau akses akun. Tidak posting, komentar, login atau mengambil cookie.';
const platform=(s:string):SocialPlatform|undefined=>{const k=s.toLowerCase()==='twitter'?'x':s.toLowerCase();return Object.hasOwn(platforms,k)?k as SocialPlatform:undefined;};
export function socialCommand(raw:string):SocialCommand|undefined{
 const t=raw.trim();if(/^\/social(?:\s+help)?$/i.test(t))return {kind:'help'};
 const m=/^\/social\s+(search|browser)\s+(\w+)\s+([^\r\n]+)$/i.exec(t);if(m){const p=platform(m[2]);return p?{kind:m[1].toLowerCase() as 'search'|'browser',platform:p,query:m[3].trim()}:{kind:'invalid'};}
 const a=/^(?:bud|abud)[,\s]+cari konten publik di\s+(\w+)\s+([^\r\n]+)$/i.exec(t);if(a){const p=platform(a[1]);return p?{kind:'search',platform:p,query:a[2].trim()}:{kind:'invalid'};}
 return /^\/social(?:\s|$)/i.test(t)?{kind:'invalid'}:undefined;
}
export function socialScope(p:SocialPlatform,raw:string){if(!Object.hasOwn(platforms,p))throw Error('Platform tidak didukung.');const q=validateSearch(raw);if(q.length>120||!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,!?_+&'()-]*$/u.test(q)||/\b(?:OR|NOT|AND)\b/.test(q))throw Error('Gunakan kata pencarian publik sederhana tanpa operator pencarian.');return {domain:platforms[p],query:q,scoped:`site:${platforms[p]} ${q}`};}
export async function searchSocial(p:SocialPlatform,q:string,port:InternetPort){const s=socialScope(p,q);return `Platform: ${p}\nDomain: ${s.domain}\n\n`+await runWebSearch(s.scoped,port,s.domain)+'\n\nHanya hasil indeks publik; bukan feed platform, tren real-time, atau isi postingan yang diverifikasi.';}
