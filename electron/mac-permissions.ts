/**
 * One-time macOS setup: ask for every permission ABUD needs, show the real status reported by macOS,
 * and open the right System Settings pane for the ones macOS only lets the user switch on there.
 * Statuses come from systemPreferences; nothing here claims a permission macOS did not report.
 */
export type MacPermission = 'microphone' | 'screen' | 'accessibility' | 'automation' | 'notifications';
export type PermState = 'granted' | 'denied' | 'not-determined' | 'restricted' | 'unknown';
export interface MacPermissionRow { id: MacPermission; label: string; why: string; state: PermState; settings: string }

export interface MacPermissionPorts {
  mediaStatus(kind: 'microphone' | 'screen'): string;
  askMicrophone(): Promise<boolean>;
  trustedAccessibility(prompt: boolean): boolean;
  /** Touch the screen-capture API once so macOS lists ABUD under Screen Recording. */
  touchScreen(): Promise<void>;
  /** A harmless Apple Event to System Events; macOS shows the Automation prompt on first use. */
  automationProbe(): Promise<boolean>;
  notify(): boolean;
  openUrl(url: string): Promise<void>;
}

const PANE = 'x-apple.systempreferences:com.apple.preference.security?';
export const MAC_ROWS: Omit<MacPermissionRow, 'state'>[] = [
  { id: 'microphone', label: 'Mikrofon', why: 'Untuk ngobrol pakai suara.', settings: PANE + 'Privacy_Microphone' },
  { id: 'screen', label: 'Rekam layar', why: 'Untuk screenshot dan analisis layar saat kamu minta.', settings: PANE + 'Privacy_ScreenCapture' },
  { id: 'accessibility', label: 'Aksesibilitas', why: 'Untuk mengetik dan klik atas perintahmu (Computer Use).', settings: PANE + 'Privacy_Accessibility' },
  { id: 'automation', label: 'Otomasi', why: 'Untuk membuka dan mengatur aplikasi lain.', settings: PANE + 'Privacy_Automation' },
  { id: 'notifications', label: 'Notifikasi', why: 'Untuk pengingat dan agenda.', settings: 'x-apple.systempreferences:com.apple.preference.notifications' },
];

const norm = (s: string): PermState => (['granted', 'denied', 'not-determined', 'restricted'].includes(s) ? (s as PermState) : 'unknown');

export function macStatus(ports: MacPermissionPorts, known: Partial<Record<MacPermission, PermState>> = {}): MacPermissionRow[] {
  return MAC_ROWS.map((r) => {
    let state: PermState = 'unknown';
    if (r.id === 'microphone' || r.id === 'screen') state = norm(ports.mediaStatus(r.id));
    else if (r.id === 'accessibility') state = ports.trustedAccessibility(false) ? 'granted' : 'denied';
    else state = known[r.id] ?? 'unknown';
    return { ...r, state };
  });
}

/** Ask for one permission. Screen Recording and Accessibility can only be switched on in System Settings, so their pane opens. */
export async function requestMac(id: MacPermission, ports: MacPermissionPorts): Promise<PermState> {
  const row = MAC_ROWS.find((r) => r.id === id);
  if (!row) return 'unknown';
  switch (id) {
    case 'microphone': {
      const before = norm(ports.mediaStatus('microphone'));
      if (before === 'granted') return 'granted';
      if (before === 'denied' || before === 'restricted') { await ports.openUrl(row.settings); return before; }
      return (await ports.askMicrophone()) ? 'granted' : 'denied';
    }
    case 'screen': {
      if (norm(ports.mediaStatus('screen')) === 'granted') return 'granted';
      await ports.touchScreen();
      const now = norm(ports.mediaStatus('screen'));
      if (now !== 'granted') await ports.openUrl(row.settings);
      return now;
    }
    case 'accessibility': {
      if (ports.trustedAccessibility(false)) return 'granted';
      ports.trustedAccessibility(true);
      return 'denied';
    }
    case 'automation': return (await ports.automationProbe()) ? 'granted' : 'denied';
    case 'notifications': return ports.notify() ? 'granted' : 'unknown';
  }
}

/** Requested in this order so each macOS prompt appears on its own. */
export const MAC_ORDER: MacPermission[] = ['microphone', 'notifications', 'automation', 'screen', 'accessibility'];
