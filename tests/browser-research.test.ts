import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('approved bounded web search to article evidence and local analysis',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/browser-research-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('13/13 PASS');
},25000);
