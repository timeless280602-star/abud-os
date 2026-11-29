/**
 * Mini mode (roadmap P4): a small always-on-top ABUD window. On macOS it drops down under the menu
 * bar icon, on Windows it sits above the tray near the clock, and without tray bounds (Linux, or a
 * tray that reports nothing) it goes to the bottom-right of the screen. Pure geometry here, so the
 * placement is tested without a display.
 */
export interface Rect { x: number; y: number; width: number; height: number }
export const MINI_SIZE = { width: 380, height: 232 } as const;
const GAP = 8;

/** Methods the mini window may call. Everything else (files, settings, keys) stays in the main window. */
export const MINI_METHODS: ReadonlySet<string> = new Set([
  'miniAsk', 'miniStatus', 'miniOpenMain', 'miniClose', 'stop', 'emergencyStop', 'emergencyStatus', 'approvals', 'approvalDecide',
]);
/** Events the mini window receives. Deltas are only forwarded for the mini chat (checked by the caller). */
export const MINI_EVENTS: ReadonlySet<string> = new Set(['state', 'provider', 'approvals', 'delta']);

const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));

export function miniBounds(work: Rect, tray: Rect | undefined, platform: NodeJS.Platform, size: { width: number; height: number } = MINI_SIZE): Rect {
  const { width, height } = size;
  // A work area smaller than the window (or none reported) pins it to the top-left instead of off-screen.
  const maxX = Math.max(work.x, work.x + work.width - width - GAP), maxY = Math.max(work.y, work.y + work.height - height - GAP);
  const fallback = { x: maxX, y: maxY, width, height };
  if (!tray || tray.width <= 0 || tray.height <= 0) return fallback;
  // The tray must be on (or at the edge of) this display, otherwise use the corner.
  const cx = tray.x + tray.width / 2, cy = tray.y + tray.height / 2;
  const inside = cx >= work.x - 80 && cx <= work.x + work.width + 80 && cy >= work.y - 80 && cy <= work.y + work.height + 80;
  if (!inside) return fallback;
  const x = clamp(cx - width / 2, work.x + GAP, maxX);
  if (platform === 'darwin') return { x, y: clamp(tray.y + tray.height + 4, work.y + GAP, maxY), width, height };
  // Windows/Linux: the taskbar can be at the bottom, top, left or right. Open away from it.
  const fromTop = cy - work.y, fromBottom = work.y + work.height - cy;
  if (cx < work.x + 40) return { x: work.x + GAP, y: clamp(cy - height / 2, work.y + GAP, maxY), width, height };
  if (cx > work.x + work.width - 40 && fromTop > 60 && fromBottom > 60) return { x: maxX, y: clamp(cy - height / 2, work.y + GAP, maxY), width, height };
  const y = fromTop < fromBottom ? clamp(tray.y + tray.height + GAP, work.y + GAP, maxY) : clamp(tray.y - height - GAP, work.y + GAP, maxY);
  return { x, y, width, height };
}

/** "mode mini", "mini mode", "kecilin abud", "jendela kecil" → open the mini window. */
export function miniCommand(raw: string): boolean {
  return /^(?:(?:abud|bud)[,\s]+)?(?:(?:buka|aktifkan|nyalakan|pakai|masuk(?:\s+ke)?)\s+)?(?:mode\s+mini|mini\s*mode|jendela\s+(?:kecil|mini)|kecil(?:in|kan)\s+(?:abud|jendela(?:nya)?))(?:\s+(?:dong|ya|abud))?[?.!]*$/i.test(String(raw ?? '').trim());
}
