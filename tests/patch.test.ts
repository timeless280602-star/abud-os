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
    // Admin accounts get UAC so an all-users install in Program Files can be written (rc.20 report).
    expect(nsi).toMatch(/RequestExecutionLevel highest/);
  });
  it('Windows closes every ABUD process, retries the lock and can finish at reboot', () => {
    expect(nsi).toMatch(/taskkill \/IM "ABUD OS\.exe" \/T \/F/);
    expect(nsi).toMatch(/ExecutablePath\.StartsWith/);
    expect(nsi).toMatch(/\$tries >= 30/);
    expect(nsi).toMatch(/Rename \/REBOOTOK "\$INSTDIR\\resources\\app\.asar\.baru" "\$INSTDIR\\resources\\app\.asar"/);
    expect(nsi).toMatch(/SetRebootFlag true/);
    expect(nsi).toMatch(/abud-patch-uji\.tmp/);
    // The finish-page launch must not run ABUD elevated.
    expect(nsi).toMatch(/explorer\.exe" "\$INSTDIR\\ABUD OS\.exe"/);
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
