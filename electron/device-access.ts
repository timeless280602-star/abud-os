/**
 * Full device access, granted once by the owner with a native confirmation and revocable at any time.
 * When on, ABUD may READ and OPEN files across the user's own folders and other data drives, and open any
 * installed application. System folders, app data, ABUD's own data, key-like files and executables stay
 * off limits, and nothing here ever writes, deletes or runs a shell command.
 */
import { win32, posix } from 'node:path';
import { SECRET_NAME } from '../shared/file-index';

export interface AccessGrant { enabled: boolean; grantedAt?: string }
export interface AccessContext { platform: NodeJS.Platform; home: string; env: Record<string, string | undefined>; dataRoot: string }

const within = (root: string, p: string, win: boolean) => {
  const rel = (win ? win32 : posix).relative(win ? root.toLowerCase() : root, win ? p.toLowerCase() : p);
  return rel === '' || (!rel.startsWith('..') && !(win ? win32 : posix).isAbsolute(rel));
};

/** Roots that full access opens for reading: the home folder, plus other data drives or volumes. */
export function fullAccessRoots(ctx: AccessContext, listDrives: () => string[]): string[] {
  const roots = [ctx.home];
  if (ctx.platform === 'win32') {
    const sys = (ctx.env.SystemDrive ?? 'C:').toUpperCase();
    for (const d of listDrives()) if (/^[A-Z]:\\$/i.test(d) && !d.toUpperCase().startsWith(sys)) roots.push(d);
  } else if (ctx.platform === 'darwin') {
    for (const d of listDrives()) if (d.startsWith('/Volumes/') && d !== '/Volumes/Macintosh HD') roots.push(d);
  }
  return [...new Set(roots)];
}

/** Folders that stay closed even with full access. */
export function blockedRoots(ctx: AccessContext): string[] {
  const p = ctx.platform === 'win32' ? win32 : posix;
  const list = [ctx.dataRoot];
  if (ctx.platform === 'win32') {
    const e = ctx.env;
    list.push(...[e.SystemRoot ?? e.SYSTEMROOT, e.ProgramFiles ?? e.PROGRAMFILES, e['ProgramFiles(x86)'] ?? e['PROGRAMFILES(X86)'], e.ProgramData ?? e.PROGRAMDATA].filter((x): x is string => !!x));
    list.push(p.join(ctx.home, 'AppData'));
  } else {
    list.push(p.join(ctx.home, 'Library'), p.join(ctx.home, '.config'), p.join(ctx.home, '.local'), '/System', '/private', '/etc');
  }
  for (const d of ['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.password-store']) list.push(p.join(ctx.home, d));
  return list;
}

/** Files that open as programs. Full access opens documents, never these. */
export const RUNNABLE_EXT = /\.(?:exe|com|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msp|scr|pif|lnk|url|reg|hta|cpl|jar|app|command|sh|scpt|workflow|pkg|dmg)$/i;

export function isBlocked(path: string, ctx: AccessContext): boolean {
  const win = ctx.platform === 'win32';
  if (SECRET_NAME.test((win ? win32 : posix).basename(path))) return true;
  if ((win ? path.split(/[\\/]/) : path.split('/')).some((seg) => /^(?:\.ssh|\.gnupg|\.git|\$recycle\.bin|system volume information)$/i.test(seg))) return true;
  return blockedRoots(ctx).some((r) => within(r, path, win));
}

/** True when full access lets ABUD read this already-resolved path. */
export function fullAccessAllows(path: string, roots: string[], ctx: AccessContext): boolean {
  const win = ctx.platform === 'win32';
  return roots.some((r) => within(r, path, win)) && !isBlocked(path, ctx);
}

export const ACCESS_DIALOG = {
  title: 'Akses penuh perangkat',
  message: 'Izinkan ABUD membaca dan membuka semua file dan aplikasi di perangkat ini?',
  detail: [
    'Yang diizinkan:',
    '• Mencari dan membaca file di folder pengguna dan drive data lain (termasuk isi PDF, Word, PowerPoint, Excel).',
    '• Membuka file dokumen dan aplikasi yang terinstal saat kamu memintanya.',
    '',
    'Yang tetap dikunci:',
    '• Folder sistem, Program Files, AppData, data internal ABUD, dan file yang mirip kunci atau kata sandi.',
    '• Menjalankan program dari file (.exe, .bat, skrip). Menghapus atau mengubah file tetap butuh persetujuan terpisah.',
    '',
    'Bisa dicabut kapan saja: Pengaturan → Skills → Akses penuh, atau ketik "cabut akses penuh".',
  ].join('\n'),
};

export type AccessCommand = { kind: 'grant' } | { kind: 'revoke' } | { kind: 'status' };
export function accessCommand(raw: string): AccessCommand | undefined {
  const t = raw.trim().toLowerCase().replace(/^(?:hey\s+)?(?:abud|bud)[,\s]+/, '').replace(/[.!?]+$/, '');
  const target = String.raw`(?:akses\s+(?:penuh|semua\s+file(?:\s+dan\s+aplikasi)?|ke\s+semua\s+file)|full\s+access)`;
  if (new RegExp(String.raw`^(?:tolong\s+)?(?:cabut|matikan|hapus|nonaktifkan|revoke|stop)\s+(?:izin\s+)?${target}(?:\s+(?:abud|perangkat|device))?$`).test(t)) return { kind: 'revoke' };
  if (new RegExp(String.raw`^(?:tolong\s+)?(?:izinkan|aktifkan|nyalakan|kasih|berikan|beri|grant|enable)\s+(?:izin\s+)?${target}(?:\s+(?:ke\s+abud|abud|perangkat|device))?$`).test(t)) return { kind: 'grant' };
  if (new RegExp(String.raw`^(?:status\s+${target}|${target}\s+(?:aktif|nyala)\s+(?:gak|nggak|tidak|belum)|apakah\s+${target}\s+aktif)$`).test(t)) return { kind: 'status' };
  return undefined;
}

/** "buka file laporan keuangan" → a search query for the file index. */
export function openFileCommand(raw: string): string | undefined {
  const m = /^(?:tolong\s+|bud,?\s+)?(?:buka(?:in|kan)?|open)\s+(?:file|dokumen|berkas)\s+(.{2,120})$/i.exec(raw.trim().replace(/[.!?]+$/, ''));
  return m?.[1].replace(/\s+(?:dong|ya|aja|sih|deh)$/i, '').trim() || undefined;
}

export const accessStatusText = (g: AccessGrant, roots: string[]) => g.enabled
  ? `Akses penuh aktif sejak ${g.grantedAt ? new Date(g.grantedAt).toLocaleString('id-ID') : '-'}. ABUD boleh membaca dan membuka file di: ${roots.join(', ')}, dan membuka aplikasi yang terinstal. Folder sistem, AppData, data ABUD, dan file mirip kunci tetap dikunci. Ketik "cabut akses penuh" untuk mematikannya.`
  : 'Akses penuh belum aktif. ABUD hanya membaca folder yang kamu tambahkan di Pengaturan → Skills. Ketik "izinkan akses penuh" untuk menyalakannya (ada konfirmasi dulu).';

