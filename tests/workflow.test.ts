import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('explicit bounded local workflow plans, verified steps and fail-stop execution',()=>{
 const output=execFileSync(process.execPath,['scripts/workflow-test.cjs'],{encoding:'utf8',timeout:20000});
 const lines=output.trim().split(/\r?\n/),passed=lines.slice(0,-1).filter(line=>line.startsWith('PASS '));
 expect(passed.length).toBeGreaterThanOrEqual(14);
 expect(passed.length).toBe(lines.length-1);
 expect(new Set(passed).size).toBe(passed.length);
 expect(lines[lines.length-1]).toBe(`${passed.length}/${passed.length} PASS`);
},25000);
