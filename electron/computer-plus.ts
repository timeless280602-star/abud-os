// RC29 PC control, part 2: running apps (CMP-05), mouse click at a screen position (CMP-03), and a terminal
// command that the owner approves every time (CMP-10). Every OS call runs a constant program; user values
// reach it only as environment variables or argv, never spliced into script text.
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type RunningApp = { pid: number; name: string; title: string; memMiB: number | null };
export type Exec = (file: string, args: string[], opts: { env?: Record<string, string>; timeoutMs: number; signal?: AbortSignal; cwd?: string }) => Promise<{ code: number | null; out: string; err: string }>;

/** Spawns without a shell, caps output, honours a timeout and an abort signal. */
export const exec: Exec = (file, args, opts) => new Promise((resolve, reject) => {
  const child = spawn(file, args, { shell: false, windowsHide: true, cwd: opts.cwd, env: { ...process.env, ...(opts.env ?? {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '', done = false;
  const finish = (e?: Error, code: number | null = null) => {
    if (done) return; done = true; clearTimeout(timer); opts.signal?.removeEventListener('abort', abort);
    e ? reject(e) : resolve({ code, out, err });
  };
  const abort = () => { child.kill(); finish(Error('Dibatalkan.')); };
  const timer = setTimeout(() => { child.kill(); err += '\n[dihentikan: melewati batas waktu]'; finish(undefined, null); }, opts.timeoutMs);
  opts.signal?.addEventListener('abort', abort, { once: true });
  child.stdout.on('data', (b) => { if (out.length < 200_000) out += b.toString(); });
  child.stderr.on('data', (b) => { if (err.length < 50_000) err += b.toString(); });
  child.on('error', (e) => finish(Error('Program tidak dapat dijalankan: ' + e.message)));
  child.on('close', (code) => finish(undefined, code));
});

const PS = () => join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const psArgs = (script: string) => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script];

/** Apps ABUD never closes: the OS shell, login and security processes, and ABUD itself. */
const PROTECTED = new Set([
  'explorer', 'dwm', 'csrss', 'winlogon', 'wininit', 'lsass', 'services', 'svchost', 'smss', 'system', 'registry', 'fontdrvhost', 'sihost', 'ctfmon', 'searchhost', 'startmenuexperiencehost', 'shellexperiencehost', 'textinputhost', 'lockapp', 'securityhealthsystray', 'msmpeng',
  'finder', 'dock', 'systemuiserver', 'windowserver', 'loginwindow', 'controlcenter', 'notificationcenter', 'spotlight', 'kernel_task', 'launchd',
  'abud os', 'abud-os', 'abud', 'electron',
]);
export const isProtected = (name: string) => PROTECTED.has(String(name).toLowerCase().replace(/\.(exe|app)$/i, '').trim());

// Windows: processes that own a visible window. Memory in bytes, converted below.
const WIN_LIST = "Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object Id,ProcessName,MainWindowTitle,WorkingSet64 | ConvertTo-Json -Compress";
// macOS: regular (Dock) apps from NSWorkspace; no permission needed.
const MAC_LIST = "ObjC.import('AppKit');var a=$.NSWorkspace.sharedWorkspace.runningApplications,o=[];for(var i=0;i<a.count;i++){var x=a.objectAtIndex(i);if(x.activationPolicy!==0)continue;o.push({pid:Number(x.processIdentifier),name:ObjC.unwrap(x.localizedName)||'',title:''});}JSON.stringify(o);";

export function parseWindowsList(json: string): RunningApp[] {
  let v: unknown;
  try { v = JSON.parse(json.trim() || '[]'); } catch { return []; }
  const rows = Array.isArray(v) ? v : v ? [v] : [];
  return rows.flatMap((r: any) => {
    const pid = Number(r?.Id), name = String(r?.ProcessName ?? '');
    if (!Number.isInteger(pid) || pid <= 0 || !name) return [];
    const ws = Number(r?.WorkingSet64);
    return [{ pid, name, title: String(r?.MainWindowTitle ?? '').slice(0, 160), memMiB: Number.isFinite(ws) ? Math.round(ws / 2 ** 20) : null }];
  }).slice(0, 200);
}
export function parseMacList(json: string): RunningApp[] {
  let v: unknown;
  try { v = JSON.parse(json.trim() || '[]'); } catch { return []; }
  return (Array.isArray(v) ? v : []).flatMap((r: any) => {
    const pid = Number(r?.pid), name = String(r?.name ?? '');
    return Number.isInteger(pid) && pid > 0 && name ? [{ pid, name, title: '', memMiB: null }] : [];
  }).slice(0, 200);
}

export async function listRunningApps(platform: NodeJS.Platform = process.platform, run: Exec = exec, signal?: AbortSignal): Promise<RunningApp[]> {
  if (platform === 'win32') return parseWindowsList((await run(PS(), psArgs(WIN_LIST), { timeoutMs: 15000, signal })).out);
  if (platform === 'darwin') return parseMacList((await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', MAC_LIST], { timeoutMs: 15000, signal })).out);
  throw Error('Daftar aplikasi berjalan hanya tersedia di Windows dan macOS.');
}

const norm = (s: string) => s.toLowerCase().replace(/\.(exe|app)$/i, '').replace(/[^a-z0-9]+/g, ' ').trim();
const ALIAS: Record<string, string> = { 'google chrome': 'chrome', 'microsoft edge': 'msedge', edge: 'msedge', word: 'winword', 'microsoft word': 'winword', powerpoint: 'powerpnt', 'vs code': 'code', vscode: 'code', 'visual studio code': 'code', 'file explorer': 'explorer' };
/** Running apps whose process or app name matches the request (exact name first, then a contained word). */
export function matchRunning(query: string, apps: RunningApp[]): RunningApp[] {
  const q = norm(query), alias = ALIAS[q];
  if (!q) return [];
  const exact = apps.filter((a) => { const n = norm(a.name); return n === q || (!!alias && n === alias); });
  if (exact.length) return exact;
  return q.length >= 3 ? apps.filter((a) => norm(a.name).includes(q) || norm(a.title).split(' ').includes(q)) : [];
}

/** Graceful close asks the app to quit (it may ask to save); force ends the process. */
export async function closeApps(targets: RunningApp[], force: boolean, platform: NodeJS.Platform = process.platform, run: Exec = exec, signal?: AbortSignal): Promise<string[]> {
  const blocked = targets.find((t) => isProtected(t.name));
  if (blocked) throw Error(`${blocked.name} dilindungi dan tidak ditutup oleh ABUD.`);
  const done: string[] = [];
  for (const t of targets.slice(0, 20)) {
    const env = { ABUD_PID: String(t.pid) };
    if (platform === 'win32') {
      const script = force
        ? 'Stop-Process -Id ([int]$env:ABUD_PID) -Force -ErrorAction Stop; "ok"'
        : '$p=Get-Process -Id ([int]$env:ABUD_PID) -ErrorAction Stop; if($p.CloseMainWindow()){"ok"}else{"nowindow"}';
      const r = await run(PS(), psArgs(script), { env, timeoutMs: 15000, signal });
      if (!/ok/.test(r.out)) throw Error(`${t.name} tidak bisa ditutup${r.err ? ': ' + r.err.split('\n')[0].slice(0, 160) : ''}.`);
    } else if (platform === 'darwin') {
      const script = "ObjC.import('AppKit');ObjC.import('stdlib');var a=$.NSRunningApplication.runningApplicationWithProcessIdentifier(Number($.getenv('ABUD_PID')));(a&&!a.isNil()&&a." + (force ? 'forceTerminate' : 'terminate') + "())?'ok':'fail';";
      const r = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script], { env, timeoutMs: 15000, signal });
      if (!/ok/.test(r.out)) throw Error(`${t.name} tidak bisa ditutup.`);
    } else throw Error('Menutup aplikasi hanya tersedia di Windows dan macOS.');
    done.push(t.name + ' (PID ' + t.pid + ')');
  }
  return done;
}

export type Display = { x: number; y: number; width: number; height: number };
/** A click target is valid only inside one of the connected displays (desktop coordinates). */
export function onScreen(x: number, y: number, displays: Display[]): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && displays.some((d) => x >= d.x && y >= d.y && x < d.x + d.width && y < d.y + d.height);
}
export type MouseButton = 'left' | 'right';
export async function clickAt(x: number, y: number, button: MouseButton, double: boolean, displays: Display[], platform: NodeJS.Platform = process.platform, run: Exec = exec, signal?: AbortSignal): Promise<void> {
  if (!onScreen(x, y, displays)) throw Error(`Posisi ${x}, ${y} di luar layar.`);
  const env = { ABUD_X: String(x), ABUD_Y: String(y), ABUD_BTN: button, ABUD_N: double ? '2' : '1' };
  if (platform === 'win32') {
    const script = [
      "Add-Type -Namespace AbudMouse -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetCursorPos(int x,int y); [DllImport(\"user32.dll\")] public static extern void mouse_event(int f,int dx,int dy,int d,int e);'",
      '[AbudMouse.U]::SetCursorPos([int]$env:ABUD_X,[int]$env:ABUD_Y) | Out-Null; Start-Sleep -Milliseconds 60',
      "$down=2;$up=4; if($env:ABUD_BTN -eq 'right'){$down=8;$up=16}",
      'for($i=0;$i -lt [int]$env:ABUD_N;$i++){[AbudMouse.U]::mouse_event($down,0,0,0,0);[AbudMouse.U]::mouse_event($up,0,0,0,0);Start-Sleep -Milliseconds 80}',
      '"ok"',
    ].join('; ');
    const r = await run(PS(), psArgs(script), { env, timeoutMs: 15000, signal });
    if (!/ok/.test(r.out)) throw Error('Klik mouse gagal' + (r.err ? ': ' + r.err.split('\n')[0].slice(0, 160) : '.'));
    return;
  }
  if (platform === 'darwin') {
    // CGEvent mouse events; macOS needs Accessibility for ABUD OS the first time.
    const script = "ObjC.import('CoreGraphics');ObjC.import('stdlib');ObjC.import('ApplicationServices');if(!$.AXIsProcessTrusted()){'noax'}else{var p=$.CGPointMake(Number($.getenv('ABUD_X')),Number($.getenv('ABUD_Y'))),r=$.getenv('ABUD_BTN')==='right',n=Number($.getenv('ABUD_N'));" +
      "$.CGEventPost(0,$.CGEventCreateMouseEvent($(),5,p,0));delay(0.06);for(var i=1;i<=n;i++){var d=$.CGEventCreateMouseEvent($(),r?3:1,p,r?1:0),u=$.CGEventCreateMouseEvent($(),r?4:2,p,r?1:0);$.CGEventSetIntegerValueField(d,1,i);$.CGEventSetIntegerValueField(u,1,i);$.CGEventPost(0,d);$.CGEventPost(0,u);delay(0.05);}'ok'}";
    const r = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script], { env, timeoutMs: 15000, signal });
    if (/noax/.test(r.out)) throw Error('Klik mouse di Mac memerlukan izin Accessibility. Izinkan ABUD OS di System Settings → Privacy & Security → Accessibility.');
    if (!/ok/.test(r.out)) throw Error('Klik mouse gagal.');
    return;
  }
  throw Error('Klik mouse hanya tersedia di Windows dan macOS.');
}

/**
 * Terminal commands that are refused even with approval: they wipe disks, break the OS or its boot,
 * shut down/sign out, or pipe a download straight into a shell.
 */
const BLOCKED: [RegExp, string][] = [
  [/\b(?:format(?:\.com)?\s+[a-z]:|diskpart|mkfs(?:\.\w+)?|dd\s+if=|fdisk|diskutil\s+(?:erase|zero|secureErase|partitionDisk|apfs\s+delete))/i, 'mengubah atau menghapus disk'],
  [/\brm\s+(?:-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)[a-z]*\s+(?:\/|~|\$HOME|\*)(?:\s|$)/i, 'menghapus seluruh folder sistem/rumah'],
  [/\b(?:Remove-Item|rd|rmdir|del|erase)\b[^\n]*(?:[A-Za-z]:\\(?:\s|$|\*|Windows|Users\\?\s*$)|-Recurse[^\n]*[A-Za-z]:\\\s*$)/i, 'menghapus folder sistem'],
  [/\b(?:shutdown|restart-computer|stop-computer|reboot|halt|poweroff|logoff|init\s+0)\b/i, 'mematikan atau memulai ulang komputer'],
  [/\b(?:bcdedit|reg\s+delete|Remove-ItemProperty\s+-Path\s+HK|vssadmin\s+delete|wbadmin\s+delete|cipher\s+\/w|csrutil|nvram|spctl\s+--master-disable)\b/i, 'mengubah boot, registry, cadangan, atau keamanan sistem'],
  [/\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]*\|\s*(?:sh|bash|zsh|iex|Invoke-Expression|python\d?)\b/i, 'menjalankan skrip langsung dari internet'],
  [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;/, 'fork bomb'],
  [/\b(?:sudo|runas)\b/i, 'meminta hak administrator'],
];
export function terminalRefusal(command: string): string | undefined {
  const c = String(command ?? '');
  if (!c.trim()) return 'Perintah kosong.';
  if (c.length > 2000) return 'Perintah terlalu panjang (maks 2000 karakter).';
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(c)) return 'Perintah berisi karakter kontrol.';
  const hit = BLOCKED.find(([re]) => re.test(c));
  return hit ? `ABUD tidak menjalankan perintah yang ${hit[1]}, walaupun disetujui.` : undefined;
}
export type TerminalResult = { code: number | null; output: string; truncated: boolean };
/** Runs one command in PowerShell (Windows) or zsh (macOS) in the home folder, 60 s max, output capped. */
export async function runTerminal(command: string, platform: NodeJS.Platform = process.platform, run: Exec = exec, signal?: AbortSignal, cap = 8000): Promise<TerminalResult> {
  const refusal = terminalRefusal(command);
  if (refusal) throw Error(refusal);
  const opts = { timeoutMs: 60_000, signal, cwd: homedir() };
  const r = platform === 'win32' ? await run(PS(), ['-NoProfile', '-NonInteractive', '-Command', command], opts)
    : platform === 'darwin' ? await run('/bin/zsh', ['-c', command], opts)
      : await run('/bin/sh', ['-c', command], opts);
  const all = (r.out + (r.err.trim() ? '\n[stderr]\n' + r.err : '')).replace(/\r\n/g, '\n').trim();
  return { code: r.code, output: all.length > cap ? all.slice(0, cap) : all, truncated: all.length > cap };
}

/** Chat commands, desktop only. "tutup spotify", "paksa tutup chrome", "aplikasi apa yang jalan", "klik di 400, 300", "/terminal dir". */
export type PcCommand =
  | { kind: 'list' }
  | { kind: 'close'; name: string; force: boolean }
  | { kind: 'click'; x: number; y: number; button: MouseButton; double: boolean }
  | { kind: 'terminal'; command: string };
export function pcPlusCommand(raw: string): PcCommand | undefined {
  const t = String(raw ?? '').trim().replace(/^(?:abud|bud)[,\s]+/i, '');
  if (/^(?:\/apps\s+running|\/proses|(?:daftar|lihat|cek|tampilkan)\s+(?:aplikasi|app|program|proses)\s+(?:yang\s+)?(?:sedang\s+)?(?:jalan|berjalan|terbuka|aktif|running)|(?:aplikasi|app|program)\s+apa\s+(?:aja|saja)\s+yang\s+(?:sedang\s+)?(?:jalan|berjalan|terbuka|kebuka|aktif))[?.!]*$/i.test(t)) return { kind: 'list' };
  let m = /^(paksa\s+)?(?:tutup|tutupin|close|quit|keluar(?:kan)?\s+dari|matikan|matiin|kill)\s+(?:aplikasi\s+|app\s+|program\s+)?(.{2,60}?)(\s+(?:secara\s+)?paksa)?[.!]*$/i.exec(t);
  if (m && !/\b(?:jendela ini|tab|pintu|lampu|ac|tv|komputer|pc|laptop|layar|abud)\b/i.test(m[2])) return { kind: 'close', name: m[2].trim(), force: !!(m[1] || m[3]) };
  m = /^(?:(klik\s+kanan|right\s*click)|(klik\s+(?:dua\s+kali|2x|ganda)|double\s*click)|klik|click)\s+(?:di|pada|at|ke)?\s*(?:posisi|koordinat)?\s*\(?\s*(\d{1,5})\s*[,x ]\s*(\d{1,5})\s*\)?[.!]*$/i.exec(t);
  if (m) return { kind: 'click', x: Number(m[3]), y: Number(m[4]), button: m[1] ? 'right' : 'left', double: !!m[2] };
  m = /^(?:\/terminal|\/cmd|jalankan\s+(?:di|lewat)\s+terminal|run\s+in\s+terminal)\s*:?\s+([\s\S]{1,2000})$/i.exec(t);
  if (m) return { kind: 'terminal', command: m[1].trim() };
  return undefined;
}
export function formatRunning(apps: RunningApp[]): string {
  if (!apps.length) return 'Tidak ada aplikasi berjendela yang terbaca.';
  const rows = [...apps].sort((a, b) => (b.memMiB ?? 0) - (a.memMiB ?? 0)).slice(0, 40)
    .map((a) => `- ${a.name}${a.title ? ' · ' + a.title.slice(0, 60) : ''}${a.memMiB !== null ? ' · ' + a.memMiB + ' MiB' : ''}${isProtected(a.name) ? ' (dilindungi)' : ''}`);
  return `${apps.length} aplikasi sedang berjalan:\n${rows.join('\n')}\n\nKetik "tutup <nama>" untuk menutup (ada konfirmasi), atau "paksa tutup <nama>" kalau aplikasinya macet.`;
}
