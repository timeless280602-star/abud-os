import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('bounded local app discovery and one-shot confirmed launching',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/application-integration-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('13/13 PASS');
},25000);
