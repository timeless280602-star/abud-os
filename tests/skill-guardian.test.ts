import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('blocks recognizable unsafe imported text at import and invocation while preserving removal',()=>{
 const output=execFileSync(process.execPath,['scripts/skill-guardian-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
