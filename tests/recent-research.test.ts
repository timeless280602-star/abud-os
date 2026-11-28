import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('bounded public recent research, source coverage and checkpoint verification',()=>{
 const output=execFileSync(process.execPath,['scripts/recent-research-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('12/12 PASS');
},25000);
