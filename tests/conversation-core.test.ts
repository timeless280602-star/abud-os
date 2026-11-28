import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
test('conversation core preserves authorized dialogue and public context across unseen fixtures',()=>{
 const out=execFileSync(process.execPath,['scripts/conversation-core-test.cjs'],{encoding:'utf8',timeout:20000});
 const summary=out.match(/^(\d+)\/(\d+) PASS$/m);
 expect(summary).not.toBeNull();
 expect(Number(summary?.[1])).toBe(Number(summary?.[2]));
 expect(Number(summary?.[1])).toBeGreaterThanOrEqual(99);
},25000);
