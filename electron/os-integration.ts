/**
 * Reminders that live in the operating system, so they still fire when ABUD is closed:
 * Windows Task Scheduler (a one-time task that shows a native toast) and macOS Reminders
 * (which also syncs to the owner's iPhone through iCloud). Plus a real-time system snapshot.
 * Command text is built here with no shell: every value is passed as data, never spliced into a shell line.
 */
export type OsReminder = { id: string; title: string; due: number };

/** Windows: PowerShell that shows a toast through the built-in notification API (no extra module). */
export function windowsToastScript(title: string) {
  const t = title.replace(/[\r\n]+/g, ' ').slice(0, 160).replace(/'/g, "''").replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]!));
  return [
    "[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]>$null",
    "[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime]>$null",
    "$x=New-Object Windows.Data.Xml.Dom.XmlDocument",
    `$x.LoadXml('<toast scenario="reminder"><visual><binding template="ToastGeneric"><text>ABUD · Pengingat</text><text>${t}</text></binding></visual><actions><action content="Tutup" arguments="dismiss" activationType="system"/></actions><audio src="ms-winsoundevent:Notification.Reminder"/></toast>')`,
    "$n=[Windows.UI.Notifications.ToastNotification]::new($x)",
    "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show($n)",
  ].join(';');
}
const encode = (script: string) => Buffer.from(script, 'utf16le').toString('base64');
export const windowsTaskName = (id: string) => 'ABUD\\Pengingat-' + id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

/** Task Scheduler XML: locale-independent start time, runs only when the user is logged on, deletes itself after. */
export function windowsTaskXml(r: OsReminder) {
  const d = new Date(r.due), p = (n: number) => String(n).padStart(2, '0');
  const local = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
  const end = new Date(r.due + 3600000);
  const endLocal = `${end.getFullYear()}-${p(end.getMonth() + 1)}-${p(end.getDate())}T${p(end.getHours())}:${p(end.getMinutes())}:00`;
  const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]!));
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>${esc('ABUD: ' + r.title.slice(0, 160))}</Description></RegistrationInfo>
  <Triggers><TimeTrigger><StartBoundary>${local}</StartBoundary><EndBoundary>${endLocal}</EndBoundary><Enabled>true</Enabled></TimeTrigger></Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><DeleteExpiredTaskAfter>PT1H</DeleteExpiredTaskAfter><ExecutionTimeLimit>PT5M</ExecutionTimeLimit><Enabled>true</Enabled></Settings>
  <Actions Context="Author"><Exec><Command>powershell.exe</Command><Arguments>-NoProfile -WindowStyle Hidden -EncodedCommand ${encode(windowsToastScript(r.title))}</Arguments></Exec></Actions>
</Task>`;
}
export const windowsCreateArgs = (id: string, xmlPath: string) => ['/Create', '/TN', windowsTaskName(id), '/XML', xmlPath, '/F'];
export const windowsDeleteArgs = (id: string) => ['/Delete', '/TN', windowsTaskName(id), '/F'];

/** macOS: AppleScript for the Reminders app. Values arrive as argv, so nothing in the title is executed. */
export const MAC_REMINDER_SCRIPT = [
  'on run argv',
  '  set t to item 1 of argv',
  '  set y to (item 2 of argv) as integer',
  '  set mo to (item 3 of argv) as integer',
  '  set dd to (item 4 of argv) as integer',
  '  set hh to (item 5 of argv) as integer',
  '  set mi to (item 6 of argv) as integer',
  '  set d to current date',
  '  set day of d to 1',
  '  set year of d to y',
  '  set month of d to mo',
  '  set day of d to dd',
  '  set time of d to (hh * 3600 + mi * 60)',
  '  tell application "Reminders"',
  '    set r to make new reminder with properties {name:t, body:"Dibuat oleh ABUD", remind me date:d}',
  '    return id of r',
  '  end tell',
  'end run',
].join('\n');
export function macReminderArgs(r: OsReminder) {
  const d = new Date(r.due);
  return ['-e', MAC_REMINDER_SCRIPT, r.title.replace(/[\r\n]+/g, ' ').slice(0, 160), String(d.getFullYear()), String(d.getMonth() + 1), String(d.getDate()), String(d.getHours()), String(d.getMinutes())];
}
export const MAC_DELETE_SCRIPT = 'on run argv\n tell application "Reminders" to delete (every reminder whose id is (item 1 of argv))\nend run';

/** "cek kondisi PC", "CPU berapa", "baterai tinggal berapa", "RAM kepake berapa" */
export function systemQuestion(raw: string): boolean {
  const t = String(raw ?? '').toLowerCase().replace(/[.!?]+$/, '').trim();
  if (t.length > 160) return false;
  if (/\b(?:beli|harga|rekomendasi|upgrade|apa itu|pengertian|cara)\b/.test(t)) return false;
  return /\b(?:cpu|prosesor|processor|ram|memori pc|memory|baterai|battery|batre|batere|disk|penyimpanan|storage|suhu|uptime)\b/.test(t) && /\b(?:berapa|cek|lihat|gimana|bagaimana|status|kondisi|sisa|tinggal|pakai|kepake|terpakai|usage|now|sekarang|realtime|real-time)\b/.test(t)
    || /\b(?:kondisi|status|info|kesehatan)\s+(?:sistem|system|pc|komputer|laptop|mac|perangkat)\b/.test(t)
    || /^(?:system info|info sistem|cek sistem|cek pc|cek laptop|cek mac)$/.test(t);
}

export interface SystemSnapshot { cpuPercent: number; cores: number; cpuModel: string; ramUsedGB: number; ramTotalGB: number; battery?: { percent: number; charging: boolean }; diskFreeGB?: number; diskTotalGB?: number; uptimeHours: number; platform: string }
const n1 = (x: number) => x.toLocaleString('id-ID', { maximumFractionDigits: 1 });
export function formatSystem(s: SystemSnapshot): string {
  const lines = [
    `CPU: ${Math.round(s.cpuPercent)}% dipakai (${s.cores} inti${s.cpuModel ? ', ' + s.cpuModel : ''}).`,
    `RAM: ${n1(s.ramUsedGB)} dari ${n1(s.ramTotalGB)} GB terpakai (${Math.round((s.ramUsedGB / s.ramTotalGB) * 100)}%).`,
  ];
  if (s.battery) lines.push(`Baterai: ${Math.round(s.battery.percent)}%${s.battery.charging ? ', sedang mengisi' : ''}.`);
  if (s.diskFreeGB !== undefined && s.diskTotalGB) lines.push(`Disk utama: sisa ${n1(s.diskFreeGB)} dari ${n1(s.diskTotalGB)} GB.`);
  lines.push(`Menyala sejak ${n1(s.uptimeHours)} jam lalu.`);
  const tips: string[] = [];
  if (s.cpuPercent >= 85) tips.push('CPU sedang sibuk sekali; tutup aplikasi berat kalau terasa lambat.');
  if (s.ramUsedGB / s.ramTotalGB >= 0.9) tips.push('RAM hampir penuh; tutup tab atau aplikasi yang tidak dipakai.');
  if (s.battery && s.battery.percent <= 20 && !s.battery.charging) tips.push('Baterai rendah; colokkan charger.');
  if (s.diskFreeGB !== undefined && s.diskFreeGB < 10) tips.push('Ruang disk tinggal sedikit.');
  return 'Kondisi ' + (s.platform === 'darwin' ? 'Mac' : 'PC') + ' sekarang:\n' + lines.map((l) => '- ' + l).join('\n') + (tips.length ? '\n\n' + tips.join(' ') : '');
}

/** Parse `pmset -g batt` (macOS) or the PowerShell battery line "<percent>|<status>" (Windows). */
export function parseBattery(platform: string, text: string): { percent: number; charging: boolean } | undefined {
  if (platform === 'darwin') {
    const m = /(\d{1,3})%;\s*([a-z ]+);/i.exec(text);
    return m ? { percent: Number(m[1]), charging: /^(?:charging|charged|finishing charge)/i.test(m[2].trim()) || /AC Power/.test(text) } : undefined;
  }
  const m = /^(\d{1,3})\|(\d+)$/.exec(text.trim());
  return m ? { percent: Number(m[1]), charging: ['2', '6', '7', '8', '9'].includes(m[2]) } : undefined;
}
