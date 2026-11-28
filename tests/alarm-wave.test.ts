import {describe,it,expect} from 'vitest';
import {alarmWave} from '../electron/alarm-wave';
describe('local alarm PCM',()=>{
 it('writes valid 8 second mono PCM WAV',()=>{const b=alarmWave();expect(b.toString('ascii',0,4)).toBe('RIFF');expect(b.toString('ascii',8,12)).toBe('WAVE');expect(b.readUInt16LE(20)).toBe(1);expect(b.readUInt16LE(22)).toBe(1);expect(b.readUInt32LE(24)).toBe(22050);expect(b.readUInt16LE(34)).toBe(16);expect(b.length).toBe(44+22050*8*2);expect(b.readUInt32LE(40)).toBe(b.length-44);});
 it('contains audible pulses and silent intervals with no clipping',()=>{const b=alarmWave();let peak=0;for(let i=44;i<b.length;i+=2)peak=Math.max(peak,Math.abs(b.readInt16LE(i)));expect(peak).toBeGreaterThan(5000);expect(peak).toBeLessThan(32767);expect(b.readInt16LE(44+Math.round(1.8*22050)*2)).toBe(0);});
});
