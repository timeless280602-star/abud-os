import {execFileSync} from 'node:child_process';
import {expect,test} from 'vitest';
test('Google Workspace OAuth, scoped local transport and fixed API operations',()=>{
 const output=execFileSync(process.execPath,['scripts/google-workspace-test.cjs'],{encoding:'utf8',timeout:30000});
 expect(output).toContain('18/18 PASS');
},35000);
