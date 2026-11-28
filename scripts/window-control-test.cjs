const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {rankWindows,windowCommand,describeWindows}=require('../electron/window-control.ts');
const {toolEnabled}=require('../electron/skill-catalog.ts');
const {agentProfiles,profileAllows}=require('../shared/agent-profiles.ts');
const {TaskGuard}=require('../electron/agent.ts');
const windows=[{id:'1',app:'chrome',title:'OpenAI - Google Chrome'},{id:'2',app:'code',title:'ABUD - Visual Studio Code'},{id:'3',app:'calculatorapp',title:'Calculator'},{id:'4',app:'notepad',title:'Chrome notes'}];
let n=0;const test=(label,fn)=>{fn();n++;console.log('PASS',label);};
test('alias outranks unrelated title',()=>assert.deepEqual(rankWindows(windows,'Google Chrome').map(w=>w.id),['1']));
test('Windows aliases and accent normalization',()=>{assert.equal(rankWindows(windows,'VS Code')[0].id,'2');assert.equal(rankWindows(windows,'Kalkulator')[0].id,'3');assert.equal(rankWindows(windows,'ÁBUD')[0].id,'2');});
test('specific window title disambiguates',()=>assert.equal(rankWindows(windows,'Chrome notes')[0].id,'4'));
test('equal matches preserved; no arbitrary winner',()=>assert.deepEqual(rankWindows([...windows,{id:'5',app:'chrome',title:'Another - Google Chrome'}],'chrome').map(w=>w.id),['1','5']));
test('no unknown, blank or tiny substring target',()=>{for(const q of ['abud.exe','', '!!!','a','nonexistent','x'.repeat(161)])assert.equal(rankWindows(windows,q).length,0);});
test('only explicit direct commands parsed',()=>{assert.deepEqual(windowCommand('Fokuskan jendela Google Chrome.'),{kind:'focus',query:'Google Chrome'});assert.deepEqual(windowCommand('/window find VS Code'),{kind:'find',query:'VS Code'});assert.deepEqual(windowCommand('tampilkan daftar jendela aktif'),{kind:'list'});for(const x of ['halo','apa itu jendela','tolong fokuskan jendela Chrome','fokuskan jendela','/agent computer fokuskan jendela Chrome'])assert.equal(windowCommand(x),undefined);});
test('display sanitizes control characters and handles no matches',()=>{assert.match(describeWindows([{id:'1',app:'chrome',title:'a\nb'}]),/a b/);assert.match(describeWindows([]),/Tidak ada/);});
test('window_find remains local and permission-gated',()=>{const p={enableTools:true,enableScreen:true,computerUse:true};assert.ok(toolEnabled('window_find',p,false));assert.equal(toolEnabled('window_find',p,true),false);for(const k of Object.keys(p))assert.equal(toolEnabled('window_find',{...p,[k]:false},false),false);});
test('profile Computer remains read-only',()=>{const p=agentProfiles.find(p=>p.id==='computer');assert.ok(profileAllows(p,'window_find'));assert.equal(profileAllows(p,'window_focus'),false);assert.equal(profileAllows(p,'window_click'),false);const g=new TaskGuard();g.begin('window_find',{query:'chrome'});g.begin('window_find',{query:'chrome'});});
test('direct commands reuse gated action and only report verified focus',()=>{const s=fs.readFileSync('electron/main.ts','utf8');assert.ok(s.indexOf('const directWindow=windowCommand(text)')<s.indexOf('if(!profile&&!imported&&cloudEligible'));assert.match(s,/if\(!toolEnabled\("window_list",store.data.preferences,remote\)\)/);assert.match(s,/directWindow.kind==="focus"&&matches.length===1/);assert.match(s,/action\("window_focus",\{id:matches\[0\].id\}/);assert.match(s,/focused.result as \{focused\?:boolean\}/);assert.match(s,/dialog.showMessageBox\(win,\{type:"question",title:"ABUD Computer Use"/);});
test('Windows target identity revalidated and no termination method added',()=>{const s=fs.readFileSync('electron/windows.ps1','utf8');assert.match(s,/StartTime.ToUniversalTime\(\).Ticks.ToString\(\) -ne \$target.started/);assert.match(s,/MainWindowTitle -cne \[string\]\$target.title/);assert.match(s,/\$ownerAfter -ne \$proc.Id/);assert.doesNotMatch(s,/Stop-Process|taskkill|CloseMainWindow/);});
test('fixed helper materialized outside archive and uses argument array',()=>{const s=fs.readFileSync('electron/desktop-tools.ts','utf8');assert.match(s,/mkdtempSync\(join\(tmpdir\(\), "abud-windows-"\)\)/);assert.match(s,/"-File",\s*helper/);assert.doesNotMatch(s,/"-EncodedCommand"/);assert.match(s,/child.stdin.end\(JSON.stringify\(input\)\)/);assert.match(s,/rmSync\(dir,/);});
// Exercise the actual helper wrapper using a simulated external Windows process.
(async()=>{
 const Module=require('node:module'),cp=require('node:child_process'),{EventEmitter}=require('node:events'),{PassThrough,Writable}=require('node:stream'),path=require('node:path');
 const load=Module._load,spawn=cp.spawn,platform=Object.getOwnPropertyDescriptor(process,'platform');
 let helper='',mode='ok',input='',killed=false;
 try{
  Module._load=function(request,parent,...rest){if(request==='./actions'&&parent?.filename.endsWith('desktop-tools.ts'))return {safeUrl:{parse:x=>x}};return load.call(this,request,parent,...rest);};
  cp.spawn=(_exe,args,options)=>{
   assert.equal(options.shell,false);assert.equal(args.at(-2),'-File');helper=args.at(-1);assert.ok(!helper.includes('app.asar'));assert.ok(args.join(' ').length<32767);
   const code=fs.readFileSync(helper,'utf8');assert.equal(code.charCodeAt(0),0xfeff);assert.match(code,/SendInput/);assert.doesNotMatch(code,/fixture-private/);
   input=''; const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:()=>{killed=true;}});
   child.stdin=new Writable({write(chunk,enc,cb){input+=chunk.toString();cb();},final(cb){cb();queueMicrotask(()=>{if(mode==='ok'){child.stdout.write(JSON.stringify({ok:true,value:{focused:true}}));child.emit('close',0);}else if(mode==='error')child.emit('error',Error('fake spawn failure'));});}});
   return child;
  };
  Object.defineProperty(process,'platform',{value:'win32'});
  const {windowsCommand}=require('../electron/desktop-tools.ts');const source=path.resolve('electron/windows.ps1');
  const value=await windowsCommand(source,{mode:'agent-focus',fixture:'fixture-private'});assert.equal(value.focused,true);assert.equal(JSON.parse(input).fixture,'fixture-private');assert.ok(!fs.existsSync(helper));n++;console.log('PASS real wrapper uses temp script and JSON stdin, cleanup');
  mode='error';await assert.rejects(windowsCommand(source,{}),/Helper Windows/);assert.ok(!fs.existsSync(helper));n++;console.log('PASS wrapper spawn error cleanup');
  mode='hang';const c=new AbortController();const pending=windowsCommand(source,{},c.signal);c.abort();await assert.rejects(pending,/Dibatalkan/);assert.ok(killed);assert.ok(!fs.existsSync(helper));n++;console.log('PASS wrapper cancellation cleanup');
 }finally{Module._load=load;cp.spawn=spawn;Object.defineProperty(process,'platform',platform);}
 console.log(`${n}/${n} PASS`);
})().catch(e=>{console.error(e);process.exitCode=1;});
