import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
test('settings workspace retains draft state, explicit save, permissions and legacy controls',()=>{
 const output=execFileSync(process.execPath,['scripts/workspace-ui-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('8/8 PASS');
},25000);
