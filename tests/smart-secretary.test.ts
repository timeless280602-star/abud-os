import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('bounded primary calendar availability and safe draft selection',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/smart-secretary-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
