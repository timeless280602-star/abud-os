import { describe, expect, it } from 'vitest';
import { windowsTaskXml, windowsToastScript, windowsCreateArgs, windowsTaskName, macReminderArgs, systemQuestion, formatSystem, parseBattery } from '../electron/os-integration';

const due = new Date(2026, 10, 29, 15, 0).getTime();
describe('reminders in the operating system', () => {
  it('Windows: a self-deleting one-time task at the local time, with the title as data', () => {
    const xml = windowsTaskXml({ id: 'abc-123', title: 'Live streaming <sore> & "test"', due });
    expect(xml).toMatch(/<StartBoundary>2026-11-29T15:00:00<\/StartBoundary>/);
    expect(xml).toMatch(/<DeleteExpiredTaskAfter>PT1H/);
    expect(xml).toMatch(/LeastPrivilege/);
    expect(xml).not.toMatch(/<sore>/);
    const script = Buffer.from(/-EncodedCommand (\S+)</.exec(xml)![1], 'base64').toString('utf16le');
    expect(script).toBe(windowsToastScript('Live streaming <sore> & "test"'));
    expect(windowsToastScript("it's")).toMatch(/it''s/);
    expect(windowsCreateArgs('abc-123', 'C:\\t.xml')).toEqual(['/Create', '/TN', 'ABUD\\Pengingat-abc-123', '/XML', 'C:\\t.xml', '/F']);
    expect(windowsTaskName('a;b&c')).toBe('ABUD\\Pengingat-abc');
  });
  it('macOS: Reminders gets the title and time as separate arguments', () => {
    const args = macReminderArgs({ id: '1', title: 'Rapat "penting"\nbesok', due });
    expect(args[0]).toBe('-e');
    expect(args.slice(2)).toEqual(['Rapat "penting" besok', '2026', '11', '29', '15', '0']);
    expect(args[1]).toMatch(/tell application "Reminders"/);
    expect(args[1]).not.toMatch(/penting/);
  });
});
describe('real-time system info', () => {
  it('recognises status questions but not shopping or definitions', () => {
    for (const q of ['CPU berapa sekarang?', 'baterai tinggal berapa', 'cek kondisi sistem', 'RAM kepake berapa', 'status pc']) expect(systemQuestion(q), q).toBe(true);
    for (const q of ['rekomendasi ram buat gaming', 'apa itu cpu', 'halo abud']) expect(systemQuestion(q), q).toBe(false);
  });
  it('reads battery output from macOS and Windows', () => {
    expect(parseBattery('darwin', "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t76%; discharging; 4:12 remaining")).toEqual({ percent: 76, charging: false });
    expect(parseBattery('darwin', "Now drawing from 'AC Power'\n -InternalBattery-0\t100%; charged; 0:00")).toEqual({ percent: 100, charging: true });
    expect(parseBattery('win32', '54|2')).toEqual({ percent: 54, charging: true });
    expect(parseBattery('win32', '')).toBeUndefined();
  });
  it('formats numbers it was given, with advice only when needed', () => {
    const out = formatSystem({ cpuPercent: 92, cores: 4, cpuModel: 'Intel i7', ramUsedGB: 7.5, ramTotalGB: 8, battery: { percent: 15, charging: false }, diskFreeGB: 40, diskTotalGB: 120, uptimeHours: 5.5, platform: 'darwin' });
    expect(out).toMatch(/^Kondisi Mac sekarang/);
    expect(out).toMatch(/CPU: 92%/);
    expect(out).toMatch(/Baterai: 15%/);
    expect(out).toMatch(/RAM hampir penuh/);
  });
});
