import { test, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
test('Calendar OAuth, event validation, local vault and API transport contract (mocked)',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/calendar-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('8/8 PASS');
},25000);
