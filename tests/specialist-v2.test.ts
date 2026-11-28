import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('built-in personal specialist roles remain local, explicit and text-only',()=>{
 expect(execFileSync(process.execPath,['scripts/specialist-v2-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('10/10 PASS');
},25000);
