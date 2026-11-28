import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('bounded general search, safe parsing and fallback without bypass',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/web-search-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
