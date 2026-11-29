import { describe, expect, it } from 'vitest';
import { accessCommand, fullAccessAllows, fullAccessRoots, isBlocked, openFileCommand, RUNNABLE_EXT, type AccessContext } from '../electron/device-access';
import { appOpenCommand, listApps, matchApp } from '../electron/app-catalog';

const win: AccessContext = {
  platform: 'win32', home: 'C:\\Users\\bara',
  env: { SystemDrive: 'C:', SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', ProgramData: 'C:\\ProgramData', APPDATA: 'C:\\Users\\bara\\AppData\\Roaming' },
  dataRoot: 'C:\\Users\\bara\\AppData\\Roaming\\ABUD OS',
};

describe('full device access', () => {
  it('opens the home folder and other data drives, not the system drive root', () => {
    expect(fullAccessRoots(win, () => ['C:\\', 'D:\\', 'E:\\'])).toEqual(['C:\\Users\\bara', 'D:\\', 'E:\\']);
  });
  it('keeps system folders, app data, ABUD data and key-like files locked', () => {
    const roots = fullAccessRoots(win, () => ['D:\\']);
    expect(fullAccessAllows('C:\\Users\\bara\\Documents\\laporan.docx', roots, win)).toBe(true);
    expect(fullAccessAllows('D:\\Kerja\\omzet.xlsx', roots, win)).toBe(true);
    expect(fullAccessAllows('c:\\users\\BARA\\documents\\x.pdf', roots, win)).toBe(true);
    for (const p of ['C:\\Windows\\System32\\drivers\\etc\\hosts', 'C:\\Program Files\\App\\a.txt', 'C:\\Users\\bara\\AppData\\Roaming\\ABUD OS\\store.json', 'C:\\Users\\bara\\.ssh\\id_rsa', 'D:\\Kerja\\.env', 'D:\\backup\\passwords.txt', 'D:\\repo\\.git\\config'])
      expect(isBlocked(p, win) || !fullAccessAllows(p, roots, win), p).toBe(true);
    expect(fullAccessAllows('C:\\Temp\\a.txt', roots, win)).toBe(false);
  });
  it('never opens programs as files', () => {
    for (const f of ['setup.exe', 'run.bat', 'x.ps1', 'a.lnk', 'b.msi', 'c.vbs']) expect(RUNNABLE_EXT.test(f)).toBe(true);
    for (const f of ['laporan.pdf', 'omzet.xlsx', 'foto.jpg']) expect(RUNNABLE_EXT.test(f)).toBe(false);
  });
  it('understands grant, revoke and status phrasing', () => {
    expect(accessCommand('izinkan akses penuh')).toEqual({ kind: 'grant' });
    expect(accessCommand('bud, aktifkan akses semua file dan aplikasi')).toEqual({ kind: 'grant' });
    expect(accessCommand('cabut akses penuh')).toEqual({ kind: 'revoke' });
    expect(accessCommand('status akses penuh')).toEqual({ kind: 'status' });
    expect(accessCommand('akses penuh itu apa')).toBeUndefined();
    expect(openFileCommand('bukain file laporan keuangan maret dong')).toBe('laporan keuangan maret');
    expect(openFileCommand('buka folder downloads')).toBeUndefined();
  });
});

describe('installed apps', () => {
  const port = (dir: string) => ({
    'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs': [{ name: 'Google Chrome.lnk', dir: false }, { name: 'Microsoft Office', dir: true }, { name: 'Command Prompt.lnk', dir: false }, { name: 'Uninstall Zoom.lnk', dir: false }],
    'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Microsoft Office': [{ name: 'Word.lnk', dir: false }, { name: 'Excel.lnk', dir: false }],
    'C:\\Users\\bara\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs': [{ name: 'Zoom Workplace.lnk', dir: false }, { name: 'Windows PowerShell.lnk', dir: false }],
  } as Record<string, { name: string; dir: boolean }[]>)[dir] ?? [];
  const apps = listApps('win32', ['C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs', 'C:\\Users\\bara\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs'], port);
  it('reads Start Menu shortcuts and leaves out terminals and uninstallers', () => {
    expect(apps.map((a) => a.name)).toEqual(['Excel', 'Google Chrome', 'Word', 'Zoom Workplace']);
  });
  it('matches spoken names', () => {
    expect(matchApp('zoom', apps)?.app.name).toBe('Zoom Workplace');
    expect(matchApp('chrome', apps)).toMatchObject({ app: { name: 'Google Chrome' }, exact: true });
    expect(matchApp('photoshop', apps)).toBeUndefined();
  });
  it('parses open and list requests without catching files or links', () => {
    expect(appOpenCommand('bukain aplikasi zoom dong')).toEqual({ kind: 'open', name: 'zoom', explicit: true });
    expect(appOpenCommand('buka excel')).toEqual({ kind: 'open', name: 'excel', explicit: false });
    expect(appOpenCommand('buka file laporan')).toBeUndefined();
    expect(appOpenCommand('buka https://contoh.id')).toBeUndefined();
    expect(appOpenCommand('daftar aplikasi yang terinstal')).toEqual({ kind: 'list' });
  });
});
