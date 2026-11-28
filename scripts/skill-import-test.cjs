const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),os=require('node:os'),path=require('node:path');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {parseSkill,SkillLibrary,readSkill}=require('../electron/skill-import.ts');
const md='---\nname: report-draft\ndescription: Draft a report\nlicense: MIT\n---\nUse headings and a concise summary.';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'abud-import-'));let n=0;
const test=(label,fn)=>{fn();n++;console.log('PASS',label);};
try{
 const file=path.join(root,'skills.json'),lib=new SkillLibrary(file);
 test('strict Markdown subset and CRLF',()=>{assert.equal(parseSkill(md.replace(/\n/g,'\r\n')).name,'report-draft');assert.equal(parseSkill(md).license,'MIT');});
 test('reject metadata granting capabilities and duplicate fields',()=>{for(const extra of ['allowed-tools: shell','name: other','dependencies: pip'])assert.throws(()=>parseSkill(md.replace('license: MIT','license: MIT\n'+extra)));});
 test('reject traversal, reserved names and control characters',()=>{for(const name of ['../file','documents','a--b','a\u202e'])assert.throws(()=>parseSkill(md.replace('report-draft',name)));});
 test('reject oversized content and invalid syntax',()=>{assert.throws(()=>parseSkill(md+'a'.repeat(9000)));assert.throws(()=>parseSkill('not markdown metadata'));});
 test('read real markdown and reject directory',()=>{const f=path.join(root,'SKILL.md');fs.writeFileSync(f,md);assert.equal(readSkill(f).name,'report-draft');assert.throws(()=>readSkill(root));});
 test('persist without overwriting existing skill',()=>{lib.add(parseSkill(md));assert.equal(new SkillLibrary(file).list().length,1);assert.throws(()=>lib.add(parseSkill(md)));});
 test('explicit command only; no remote activation',()=>{assert.equal(lib.resolve('report-draft',false),undefined);assert.equal(lib.resolve('/skill report-draft draft it',false).request,'draft it');assert.throws(()=>lib.resolve('/skill report-draft draft it',true));assert.throws(()=>lib.resolve('/skill missing test',false));});
 test('remove survives restart',()=>{lib.remove('report-draft');assert.deepEqual(new SkillLibrary(file).list(),[]);assert.throws(()=>lib.remove('report-draft'));});
 test('corrupt registry fails closed',()=>{fs.writeFileSync(file,'[{"name":"bad"}]');assert.throws(()=>lib.list());});
 test('local-only enforcement wired at all boundaries',()=>{const s=fs.readFileSync('electron/main.ts','utf8');assert.match(s,/toolEnabled\(t\.function\.name,prefs,remote\)&&!imported/);assert.match(s,/!imported&&cloudEligible/);assert.match(s,/!imported&&!remote&&prefs\.autoRecallLocal/);assert.match(s,/imported&&response\.calls\.length/);assert.match(s,/method\.startsWith\("importedSkill"\)&&remote/);assert.match(s,/messages\.splice\(0,messages\.length/);});
}finally{fs.rmSync(root,{recursive:true,force:true});}
console.log(`${n}/${n} PASS`);
