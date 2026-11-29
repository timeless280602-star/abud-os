import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const nsi = readFileSync('build/patch/windows-patch.nsi', 'utf8');
const sh = readFileSync('build/patch/mac-patch.sh', 'utf8');
const apple = readFileSync('build/patch/mac-patch.applescript', 'utf8');
const maker = readFileSync('scripts/make-patch.mjs', 'utf8').replace(/^\s*\/\/.*$/gm, '');

describe('patch for an installed ABUD', () => {
  it('ships only ABUD code, never node_modules, settings or user data', () => {
    expect(maker).toMatch(/\['dist', 'dist-electron', 'third-party\/openjarvis'\]/);
    expect(maker).not.toMatch(/node_modules|userData|\.env/);
  });
  it('Windows keeps the old app.asar and puts it back when writing fails', () => {
    expect(nsi).toMatch(/Rename "app\.asar" "app\.asar\.sebelum-patch"/);
    expect(nsi).toMatch(/Rename "app\.asar\.sebelum-patch" "app\.asar"/);
    expect(nsi).toMatch(/RequestExecutionLevel user/);
  });
  it('macOS only patches ABUD, backs up, re-signs with the original entitlements and restores on failure', () => {
    expect(sh).toMatch(/id\.abud\.desktop/);
    expect(sh).toMatch(/app\.asar\.sebelum-patch/);
    expect(sh).toMatch(/--options runtime --entitlements "\$ENT"/);
    expect(sh).toMatch(/trap restore ERR/);
    expect(sh).not.toMatch(/xattr|spctl|--master-disable/);
    expect(apple).toMatch(/pkill -TERM -x 'ABUD OS'/);
    expect(apple).not.toMatch(/application id/);
  });
});
