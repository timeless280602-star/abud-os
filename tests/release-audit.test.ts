import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('rejects recognizable cloud credentials and oversized SSE frames; preserves scheduler ordering',()=>{
 const output=execFileSync(process.execPath,['scripts/release-audit-test.cjs'],{encoding:'utf8',timeout:20000});
 expect(output).toContain('17/17 PASS');
},25000);
