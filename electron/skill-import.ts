import { existsSync, lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { TextDecoder } from 'node:util';
import { inspectSkill, assertSkillAllowed } from './skill-guardian';
import { parseManifest, importedHealth, type Manifest, type Runtime, type Health } from './skill-manifest';

export const SKILL_BYTES=16*1024;
const MAX_SKILLS=20;
const NAME=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const reserved=new Set(['documents','dataset','browser','files','memory','desktop','reminders','notes']);
export type ImportedSkill={name:string;description:string;license:string;guide:string;manifest?:Manifest};
function validName(name:string){return name.length<=64&&NAME.test(name)&&!reserved.has(name);}
export function parseSkill(raw:string):ImportedSkill {
 if(Buffer.byteLength(raw,'utf8')>SKILL_BYTES||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(raw))throw Error('Skill terlalu besar atau berisi karakter kontrol.');
 const m=/^---\n([\s\S]+?)\n---\n([\s\S]+)$/.exec(raw.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'));
 if(!m)throw Error('Gunakan SKILL.md dengan frontmatter name, description, license (opsional) dan panduan.');
 const meta=new Map<string,string>();
 for(const line of m[1].split('\n')){
  if(!line.trim()||line.trimStart().startsWith('#'))continue;
  const pair=/^(name|description|license|version|os|arch|min-abud):[ \t]*(.+)$/.exec(line);
  if(!pair||meta.has(pair[1]))throw Error('Metadata tidak didukung atau duplikat; preview hanya mendukung skill panduan teks.');
  const value=pair[2].trim().replace(/^(?:"([^"]*)"|'([^']*)')$/,'$1$2');
  meta.set(pair[1],value);
 }
 const name=meta.get('name')??'',description=meta.get('description')??'',license=meta.get('license')??'Tidak dicantumkan',guide=m[2].trim();
 if(!validName(name)||!description||description.length>300||!license||license.length>150||!guide||guide.length>8000)throw Error('Nama, deskripsi, lisensi, atau panjang panduan tidak valid.');
 const manifest=parseManifest(meta);
 return Object.keys(manifest).length?{name,description,license,guide,manifest}:{name,description,license,guide};
}
export function readSkill(path:string){
 const stat=lstatSync(path);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size>SKILL_BYTES)throw Error('Pilih file Markdown biasa maksimal 16 KiB.');
 return parseSkill(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path)));
}
function validateStored(x:unknown):ImportedSkill {
 if(!x||typeof x!=='object')throw Error('Registry skill tidak valid.');
 const {name,description,license,guide,manifest}=x as ImportedSkill;
 if([name,description,license,guide].some(v=>typeof v!=='string')||[name,description,license].some(v=>/[\r\n]/.test(v)))throw Error('Registry skill tidak valid.');
 if(manifest!==undefined&&(typeof manifest!=='object'||manifest===null||Array.isArray(manifest)))throw Error('Registry skill tidak valid.');
 let extra='';
 if(manifest){const m=manifest as Record<string,unknown>;const join=(v:unknown)=>Array.isArray(v)&&v.every(i=>typeof i==='string')?v.join(', '):v;const lines=[['version',m.version],['os',join(m.os)],['arch',join(m.arch)],['min-abud',m.minAbud]].filter(([,v])=>v!==undefined);if(lines.some(([,v])=>typeof v!=='string'||/[\r\n]/.test(v as string)))throw Error('Registry skill tidak valid.');extra=lines.map(([k,v])=>`${k}: ${v}\n`).join('');}
 return parseSkill(`---\nname: ${name}\ndescription: ${description}\nlicense: ${license}\n${extra}---\n${guide}`);
}
export class SkillLibrary {
 constructor(private file:string){}
 list():ImportedSkill[]{
  if(!existsSync(this.file))return [];
  if(lstatSync(this.file).size>MAX_SKILLS*SKILL_BYTES*2)throw Error('Registry skill terlalu besar.');
  const raw:unknown=JSON.parse(readFileSync(this.file,'utf8'));
  if(!Array.isArray(raw)||raw.length>MAX_SKILLS)throw Error('Registry skill tidak valid.');
  const items=raw.map(validateStored);
  if(new Set(items.map(x=>x.name)).size!==items.length)throw Error('Registry skill memiliki nama duplikat.');
  return items;
 }
 private save(items:ImportedSkill[]){writeFileSync(this.file+'.tmp',JSON.stringify(items),{mode:0o600});renameSync(this.file+'.tmp',this.file);}
 add(skill:Omit<ImportedSkill,'manifest'>&{manifest?:unknown}){
  const items=this.list(),valid=validateStored(skill);
  assertSkillAllowed(inspectSkill(valid));
  if(items.some(x=>x.name===valid.name))throw Error('Skill sudah ada. Hapus versi lama terlebih dahulu jika ingin mengganti.');
  if(items.length>=MAX_SKILLS)throw Error('Maksimal 20 skill impor.');
  this.save([...items,valid]);
 }
 remove(name:string){const items=this.list();if(!items.some(x=>x.name===name))throw Error('Skill tidak ditemukan.');this.save(items.filter(x=>x.name!==name));}
 /** Manifest v2 health of each stored skill on this device. */
 health(rt:Runtime):(ImportedSkill&{health:Health})[]{return this.list().map(x=>({...x,health:importedHealth(x.manifest,rt,inspectSkill(x).blocked)}));}
 resolve(text:string,remote:boolean,rt?:Runtime){
  if(!/^\/skill(?:\s|$)/i.test(text))return undefined;
  if(remote)throw Error('Skill impor hanya tersedia pada chat desktop.');
  const m=/^\/skill\s+([a-z][a-z0-9-]{0,63})\s+([\s\S]+)$/i.exec(text);
  if(!m||!m[2].trim())throw Error('Gunakan /skill nama-skill instruksi lu.');
  const skill=this.list().find(x=>x.name===m[1]);
  if(!skill)throw Error('Skill tidak ditemukan. Periksa Skill & Model Lokal.');
  assertSkillAllowed(inspectSkill(skill));
  if(rt){const h=importedHealth(skill.manifest,rt);if(h.status!=='siap')throw Error(`Skill ${skill.name} tidak bisa dipakai di perangkat ini: ${h.issues.join(' ')}`);}
  return {skill,request:m[2].trim()};
 }
}
