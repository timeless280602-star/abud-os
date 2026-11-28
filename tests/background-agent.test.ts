import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
test('local text-only background stages, persistence, retry, cancellation and tool boundary',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/background-agent-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('10/10 PASS');
},25000);
