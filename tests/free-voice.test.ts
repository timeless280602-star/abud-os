import { it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
it('Fish Original and Free preserve reference ID; explicit consent; no automatic retry on payment error',()=>{
  const out=execFileSync(process.execPath,['scripts/free-voice-test.cjs'],{encoding:'utf8',timeout:20000});
  expect(out).toContain('11/11 PASS');
},25000);
