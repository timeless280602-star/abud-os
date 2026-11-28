import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
test('reported UAT intents route to local deterministic handlers without provider, direct routine actions and retain sensitive boundaries',()=>{
 const output=execFileSync(process.execPath,['scripts/uat-routing-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
