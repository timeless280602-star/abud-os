import { it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
it('transcript echo guard, private thinking removal and cancelled playback',()=>{
  const out=execFileSync(process.execPath,['scripts/voice-echo-test.cjs'],{encoding:'utf8',timeout:20000});
  expect(out).toContain('12/12 PASS');
},25000);
