import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
it('validates meeting launch, bounded schedule, sanitized mobile dashboard and visual context',()=>{const out=execFileSync(process.execPath,['scripts/meeting-companion-test.cjs'],{encoding:'utf8'});expect(out).toContain('10/10 PASS');},15000);
