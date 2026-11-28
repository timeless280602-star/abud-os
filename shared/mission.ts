/**
 * F16 ABUD Mission Control: one screen that answers "is everything okay, and what needs me?".
 * Pure aggregation of state ABUD already holds; it never acts. Each attention item names the
 * place where the owner can deal with it.
 */
export type MissionTab = 'inbox' | 'agents' | 'house' | 'settings' | 'activity';
export interface MissionInput {
  now: number;
  safety: { locked: boolean; reason?: string };
  tasks: { id: string; title: string; status: string; due: number; error?: string }[];
  reminders: { title: string; due: number; fired?: boolean }[];
  inbox: { unread: number; latest: { title: string; source: string; at: number }[] };
  monitors: { enabled: number; total: number };
  home?: { enabled: boolean; simulated: boolean; connected: boolean; devices: { name: string; available: boolean }[]; routines: number };
  devices: { name: string; lastSeenAt?: number; revoked?: boolean }[];
  usage: { todayCalls: number; cloudShare: number; tokensRemaining?: number };
  system: { freeRamGiB: number; totalRamGiB: number; uptimeS: number; localModel: string };
}
export interface Attention { level: 'critical' | 'warning' | 'info'; text: string; tab: MissionTab }
export interface MissionView {
  attention: Attention[];
  tasks: { running: number; queued: number; failed: number; next?: { title: string; due: number } };
  reminders: { title: string; due: number }[];
  inbox: MissionInput['inbox'];
  monitors: MissionInput['monitors'];
  home?: { label: string; devices: number; unavailable: number; routines: number };
  devices: { name: string; online: boolean }[];
  usage: MissionInput['usage'];
  system: MissionInput['system'];
  locked: boolean;
}

const ONLINE_MS = 2 * 60_000;
export function buildMission(i: MissionInput): MissionView {
  const attention: Attention[] = [];
  if (i.safety.locked) attention.push({ level: 'critical', text: 'Emergency Stop aktif' + (i.safety.reason ? `: ${i.safety.reason}` : '') + '. Semua tindakan berhenti sampai dilanjutkan.', tab: 'settings' });
  const failed = i.tasks.filter((t) => t.status === 'failed' || t.status === 'interrupted');
  for (const t of failed.slice(0, 3)) attention.push({ level: 'warning', text: `Tugas "${t.title}" ${t.status === 'failed' ? 'gagal' : 'terhenti'}${t.error ? ': ' + t.error.slice(0, 120) : ''}.`, tab: 'agents' });
  if (failed.length > 3) attention.push({ level: 'warning', text: `${failed.length - 3} tugas lain juga gagal atau terhenti.`, tab: 'agents' });
  const offline = i.home?.enabled ? i.home.devices.filter((d) => !d.available) : [];
  if (i.home?.enabled && !i.home.simulated && !i.home.connected) attention.push({ level: 'warning', text: 'ABUD Home tidak tersambung ke Home Assistant.', tab: 'house' });
  if (offline.length) attention.push({ level: 'warning', text: `${offline.length} perangkat rumah tidak tersedia: ${offline.slice(0, 3).map((d) => d.name).join(', ')}${offline.length > 3 ? ', …' : ''}.`, tab: 'house' });
  if (i.system.freeRamGiB < 1.5) attention.push({ level: 'warning', text: `RAM bebas tinggal ${i.system.freeRamGiB.toLocaleString('id-ID', { maximumFractionDigits: 1 })} GiB. Model lokal bisa lambat atau gagal.`, tab: 'activity' });
  if (i.usage.tokensRemaining !== undefined && i.usage.tokensRemaining < 2000) attention.push({ level: 'info', text: 'Kuota Groq Free menit ini hampir habis; jawaban berikutnya bisa lewat model lokal.', tab: 'settings' });
  if (i.inbox.unread) attention.push({ level: 'info', text: `${i.inbox.unread} item belum dibaca di Kotak masuk.`, tab: 'inbox' });
  const live = i.tasks.filter((t) => t.status === 'queued' || t.status === 'running' || t.status === 'paused').sort((a, b) => a.due - b.due);
  const next = live.find((t) => t.status !== 'paused');
  return {
    attention,
    tasks: { running: i.tasks.filter((t) => t.status === 'running').length, queued: i.tasks.filter((t) => t.status === 'queued').length, failed: failed.length, ...(next ? { next: { title: next.title, due: next.due } } : {}) },
    reminders: i.reminders.filter((r) => !r.fired && r.due >= i.now).sort((a, b) => a.due - b.due).slice(0, 3).map(({ title, due }) => ({ title, due })),
    inbox: { unread: i.inbox.unread, latest: i.inbox.latest.slice(0, 4) },
    monitors: i.monitors,
    ...(i.home?.enabled ? { home: { label: i.home.simulated ? 'Simulator (bukan perangkat nyata)' : i.home.connected ? 'Home Assistant tersambung' : 'Home Assistant terputus', devices: i.home.devices.length, unavailable: offline.length, routines: i.home.routines } } : {}),
    devices: i.devices.filter((d) => !d.revoked).map((d) => ({ name: d.name, online: !!d.lastSeenAt && i.now - d.lastSeenAt < ONLINE_MS })),
    usage: i.usage,
    system: i.system,
    locked: i.safety.locked,
  };
}
