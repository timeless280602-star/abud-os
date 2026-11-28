import { win32 } from 'node:path';
// Do not search PATH, execute a downloaded installer, or overwrite a user-selected venv.
export function pythonCandidates(env:NodeJS.ProcessEnv,platform:string){
 if(platform==='darwin')return ['/Library/Frameworks/Python.framework/Versions/3.11/bin/python3.11','/opt/homebrew/bin/python3.11','/usr/local/bin/python3.11'];
 if(platform!=='win32')return [];
 return [env.LOCALAPPDATA&&win32.join(env.LOCALAPPDATA,'Programs','Python','Python311','python.exe'),env.ProgramFiles&&win32.join(env.ProgramFiles,'Python311','python.exe')].filter((p):p is string=>!!p&&/^[a-z]:\\/i.test(p));
}
export const localRequirements=['python-docx','python-pptx','openpyxl','reportlab','markitdown','faster-whisper'];
export const probePackages='import json,importlib.metadata as m,sys; names=json.loads(sys.argv[1]); found={d.metadata.get("Name","").lower().replace("_","-"):d.version for d in m.distributions()}; print(json.dumps({n:found.get(n) for n in names}))';
export function needsPackages(found:Record<string,unknown>,names:string[]){return names.filter(n=>typeof found[n]!=='string'||!found[n]);}
