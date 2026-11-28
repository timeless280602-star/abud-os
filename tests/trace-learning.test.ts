import { it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
it('trace-driven local light-chat routing respects resource constraints, evidence and explicit model preference',()=>{
 expect(execFileSync(process.execPath,['scripts/trace-learning-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('13/13 PASS');
},25000);
