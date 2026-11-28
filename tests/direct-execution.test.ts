import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
test('direct text and voice dispatch executes bounded routine tools, with no modal and permission guards',()=>{
 const out=execFileSync(process.execPath,['scripts/direct-execution-test.cjs'],{encoding:'utf8',timeout:20000});
 const summary=out.match(/^(\d+)\/(\d+) PASS$/m);
 expect(summary).not.toBeNull();
 expect(Number(summary?.[1])).toBe(Number(summary?.[2]));
 expect(Number(summary?.[1])).toBeGreaterThanOrEqual(84);
},25000);
