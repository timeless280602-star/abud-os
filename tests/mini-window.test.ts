import { describe, expect, it } from 'vitest';
import { miniBounds, miniCommand, MINI_METHODS, MINI_SIZE } from '../electron/mini-window';

const work = { x: 0, y: 25, width: 1440, height: 875 }; // macOS: menu bar 25 px
const winWork = { x: 0, y: 0, width: 1920, height: 1040 }; // Windows: taskbar 40 px at the bottom
const { width: W, height: H } = MINI_SIZE;
const inside = (b: { x: number; y: number; width: number; height: number }, a: typeof work) =>
  b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;

describe('mini mode placement', () => {
  it('macOS: drops down under the menu bar icon', () => {
    const b = miniBounds(work, { x: 1200, y: 0, width: 24, height: 24 }, 'darwin');
    expect(b).toEqual({ x: Math.round(1212 - W / 2), y: 33, width: W, height: H });
    expect(inside(b, work)).toBe(true);
  });
  it('macOS: an icon at the far right edge keeps the window on screen', () => {
    const b = miniBounds(work, { x: 1420, y: 0, width: 20, height: 24 }, 'darwin');
    expect(b.x + b.width).toBeLessThanOrEqual(1440 - 8);
    expect(inside(b, work)).toBe(true);
  });
  it('Windows: opens above a bottom taskbar near the clock', () => {
    const b = miniBounds(winWork, { x: 1750, y: 1045, width: 24, height: 30 }, 'win32');
    expect(b.y + b.height).toBeLessThanOrEqual(1040 - 8);
    expect(b.x + b.width).toBeLessThanOrEqual(1920 - 8);
    expect(inside(b, winWork)).toBe(true);
  });
  it('Windows: a top taskbar opens below it, a left taskbar opens beside it', () => {
    const top = { x: 0, y: 40, width: 1920, height: 1040 };
    expect(miniBounds(top, { x: 1750, y: 5, width: 24, height: 30 }, 'win32').y).toBe(48);
    const left = { x: 60, y: 0, width: 1860, height: 1080 };
    const b = miniBounds(left, { x: 15, y: 1000, width: 30, height: 24 }, 'win32');
    expect(b.x).toBe(68); expect(inside(b, left)).toBe(true);
  });
  it('no tray bounds (Linux) or a tray on another display: bottom-right corner', () => {
    expect(miniBounds(winWork, undefined, 'linux')).toEqual({ x: 1920 - W - 8, y: 1040 - H - 8, width: W, height: H });
    expect(miniBounds(winWork, { x: 0, y: 0, width: 0, height: 0 }, 'win32')).toEqual({ x: 1920 - W - 8, y: 1040 - H - 8, width: W, height: H });
    expect(miniBounds(winWork, { x: 4000, y: 1050, width: 24, height: 24 }, 'win32')).toEqual({ x: 1920 - W - 8, y: 1040 - H - 8, width: W, height: H });
  });
  it('a work area smaller than the window (or none) never goes off-screen', () => {
    expect(miniBounds({ x: 0, y: 0, width: 0, height: 0 }, undefined, 'linux')).toEqual({ x: 0, y: 0, width: W, height: H });
  });
  it('a tiny screen still keeps the window inside the work area', () => {
    const small = { x: 0, y: 0, width: 1024, height: 600 };
    expect(inside(miniBounds(small, { x: 1000, y: 570, width: 24, height: 30 }, 'win32'), small)).toBe(true);
  });
});

describe('mini mode commands and limits', () => {
  it('recognises the command in Indonesian and English', () => {
    for (const t of ['mode mini', 'Bud, buka mode mini dong', 'mini mode', 'kecilin abud', 'jendela kecil', 'aktifkan mode mini!']) expect(miniCommand(t), t).toBe(true);
    for (const t of ['mode mini itu apa?', 'beli mini cooper', 'kecilin volume', 'buka mode gelap']) expect(miniCommand(t), t).toBe(false);
  });
  it('the mini window cannot reach settings, keys, files or history', () => {
    for (const m of ['snapshot', 'saveSettings', 'clearKeys', 'addFolder', 'exportChat', 'guardianLog', 'deleteChat', 'chat']) expect(MINI_METHODS.has(m), m).toBe(false);
    for (const m of ['miniAsk', 'stop', 'emergencyStop', 'approvals', 'approvalDecide']) expect(MINI_METHODS.has(m), m).toBe(true);
  });
});
