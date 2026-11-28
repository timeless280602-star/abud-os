import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('shared natural conversation guidance preserves facts, preference and tool boundaries',()=>{
 const output=execFileSync(process.execPath,['scripts/conversation-style-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('9/9 PASS');
},25000);
