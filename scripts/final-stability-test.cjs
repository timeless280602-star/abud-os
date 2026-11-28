const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {LocalScheduler}=require('../electron/scheduler.ts');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'abud-final-'));let n=0;
function check(name,fn){fn();n++;console.log('PASS',name)}
function setup(){const file=path.join(root,`r-${n}.json`);let now=1000;const fired=[];const make=()=>new LocalScheduler(file,x=>fired.push(x),()=>now);const s=make();return{file,s,make,fired,time:v=>now=v};}
try{
check('failed add does not mutate memory or disk',()=>{const {file,s,make}=setup();const a=s.add('a',2000);fs.mkdirSync(file+'.tmp');assert.throws(()=>s.add('b',3000));assert.deepEqual(s.list(),[a]);assert.deepEqual(make().list(),[a]);});
check('failed cancellation retains reminder',()=>{const {file,s,make}=setup();const a=s.add('a',2000);fs.mkdirSync(file+'.tmp');assert.throws(()=>s.cancel(a.id));assert.deepEqual(s.list(),[a]);assert.deepEqual(make().list(),[a]);});
check('failed fire stays pending and retries once',()=>{const {file,s,make,fired,time}=setup();const a=s.add('a',2000);time(2000);fs.mkdirSync(file+'.tmp');assert.throws(()=>s.tick());assert.equal(s.list()[0].fired,false);assert.equal(fired.length,0);assert.equal(make().list()[0].fired,false);fs.rmdirSync(file+'.tmp');s.tick();s.tick();make().tick();assert.equal(fired.length,1);assert.equal(fired[0].id,a.id);});
check('returned items are detached',()=>{const {s}=setup();const a=s.add('a',2000);a.title='changed';s.list()[0].fired=true;assert.equal(s.list()[0].title,'a');assert.equal(s.list()[0].fired,false);});
check('invalid stored records fail closed without overwrite',()=>{const {file,make}=setup();const valid={id:'a',title:'a',due:2000,fired:false};for(const rows of [[null],[{...valid,due:'2000'}],[{...valid,fired:0}],[{...valid,title:''}],[valid,valid],Array.from({length:301},(_,i)=>({...valid,id:String(i)}))]){const raw=JSON.stringify(rows);fs.writeFileSync(file,raw);assert.throws(make);assert.equal(fs.readFileSync(file,'utf8'),raw);}});
check('oversized stored file rejected',()=>{const {file,make}=setup();fs.writeFileSync(file,' '.repeat(1024*1024+1));assert.throws(make);});
check('legacy valid records and unknown metadata load',()=>{const {file,make}=setup();fs.writeFileSync(file,JSON.stringify([{id:'legacy',title:'legacy',due:2000,fired:false,extra:1}]));assert.deepEqual(make().list(),[{id:'legacy',title:'legacy',due:2000,fired:false}]);});
check('no-op cancellation leaves disk intact',()=>{const {file,s}=setup();s.add('a',2000);const raw=fs.readFileSync(file,'utf8');fs.mkdirSync(file+'.tmp');s.cancel('unknown');assert.equal(fs.readFileSync(file,'utf8'),raw);});
check('notification exception does not duplicate committed reminder',()=>{const {file,time}=setup();let now=1000,calls=0;const s=new LocalScheduler(file,()=>{calls++;throw Error('notify')},()=>now);s.add('a',2000);now=2000;assert.throws(()=>s.tick());s.tick();new LocalScheduler(file,()=>calls++,()=>now).tick();assert.equal(calls,1);});
console.log(`${n}/${n} PASS`);
}finally{fs.rmSync(root,{recursive:true,force:true});}
