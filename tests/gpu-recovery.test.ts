import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('GPU advisory routing and local Ollama startup recovery',()=>{expect(execFileSync(process.execPath,['scripts/gpu-recovery-test.cjs'],{encoding:'utf8',timeout:20000})).toContain('12/12 PASS');},25000);
