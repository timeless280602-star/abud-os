import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('Agent budget, anti-replay, local semantic recall, and ephemeral desktop targets (mock)',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/agent-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
