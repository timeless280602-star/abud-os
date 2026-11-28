import {test,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {preferencesSchema} from '../shared/contracts';
import {validateAction} from '../electron/actions';
test('local routine persistence, quiet hours and notification policy',()=>{
 const output=execFileSync(process.execPath,[resolve('scripts/routine-test.cjs')],{encoding:'utf8',timeout:20000});
 expect(output).toContain('10/10 PASS');
},25000);
test('routine schemas default off and reject unsafe schedules',()=>{
 expect(preferencesSchema.parse({}).quietHours).toBe(false);
 expect(()=>preferencesSchema.parse({quietStart:'25:00'})).toThrow();
 expect(()=>validateAction('create_routine',{kind:'shell',title:'x',when:'2026-12-01T09:00:00+07:00',repeatMinutes:1440})).toThrow();
 expect(()=>validateAction('create_routine',{kind:'briefing',title:'x',when:'2026-12-01T09:00:00+07:00',repeatMinutes:1})).toThrow();
 expect(validateAction('create_routine',{kind:'briefing',title:'x',when:'2026-12-01T09:00:00+07:00',repeatMinutes:1440})).toMatchObject({kind:'briefing'});
});
