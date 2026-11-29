import { win32 } from 'node:path';
// Do not search PATH, execute a downloaded installer, or overwrite a user-selected venv.
export function pythonCandidates(env:NodeJS.ProcessEnv,platform:string){
 if(platform==='darwin')return ['/Library/Frameworks/Python.framework/Versions/3.11/bin/python3.11','/opt/homebrew/bin/python3.11','/usr/local/bin/python3.11'];
 if(platform!=='win32')return [];
 return [env.LOCALAPPDATA&&win32.join(env.LOCALAPPDATA,'Programs','Python','Python311','python.exe'),env.ProgramFiles&&win32.join(env.ProgramFiles,'Python311','python.exe')].filter((p):p is string=>!!p&&/^[a-z]:\\/i.test(p));
}
// MarkItDown reads Word/PDF/Excel only with its optional extras; a bare `markitdown` install
// passes a name-only probe yet fails on .docx. Probe the extras' own packages as well.
export const documentExtras=['mammoth','pdfminer.six','pandas','xlrd'];
export const localRequirements=['python-docx','python-pptx','openpyxl','reportlab','markitdown',...documentExtras,'faster-whisper'];
/** Writes a small .docx with python-docx and reads it back through MarkItDown; prints "ready" only when the text survives. */
export const documentReadCheck=[
 'import os,sys,tempfile',
 'from docx import Document',
 'from markitdown import MarkItDown',
 'd=tempfile.mkdtemp(prefix="abud-doccheck-")',
 'p=os.path.join(d,"check.docx")',
 'doc=Document();doc.add_paragraph("ABUD document check 7319");doc.save(p)',
 't=MarkItDown().convert(p).text_content',
 'os.remove(p);os.rmdir(d)',
 'print("ready" if "7319" in t else "unreadable")',
].join('\n');
export const probePackages='import json,importlib.metadata as m,sys; names=json.loads(sys.argv[1]); found={d.metadata.get("Name","").lower().replace("_","-"):d.version for d in m.distributions()}; print(json.dumps({n:found.get(n) for n in names}))';
export function needsPackages(found:Record<string,unknown>,names:string[]){return names.filter(n=>typeof found[n]!=='string'||!found[n]);}
