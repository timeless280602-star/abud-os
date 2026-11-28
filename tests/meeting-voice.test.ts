import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('voice approvals are explicit, one shot, expiring and meeting-bound',()=>{const out=execFileSync(process.execPath,['scripts/meeting-voice-test.cjs'],{encoding:'utf8'});expect(out).toContain('11/11 PASS');},15000);
