import {execFileSync} from 'node:child_process';
import {expect,test} from 'vitest';
test('private workspace observation, local OpenJarvis adapter and installer targets',()=>{
 const output=execFileSync(process.execPath,['scripts/private-workspace-test.cjs'],{encoding:'utf8',timeout:30000});
 expect(output).toContain('PASS');
 expect(output).toMatch(/(\d+)\/\1 PASS/);
},35000);
