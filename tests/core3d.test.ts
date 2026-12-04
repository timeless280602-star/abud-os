import { describe, expect, it } from 'vitest';
import { visualTargets, activityFromStep, amplitude, approach } from '../src/core3d/visual-state';
import { pickQuality, adaptTier, oldIntelGpu, PROFILES, type Capability } from '../src/core3d/quality';
import { buildAvatar, buildAvatarWire, headRadius } from '../src/core3d/avatar-geometry';

const cap = (o: Partial<Capability> = {}): Capability => ({ webgl: true, webgl2: true, renderer: 'NVIDIA GeForce RTX 3060', software: false, cores: 8, memoryGb: 16, ...o });

describe('visual state mapping (real runtime state only)', () => {
  it('maps every assistant state to distinct, bounded targets', () => {
    const states = ['idle', 'listening', 'transcribing', 'thinking', 'speaking', 'executing', 'error'] as const;
    const labels = new Set(states.map((s) => visualTargets(s).label));
    expect(labels.size).toBe(states.length);
    for (const s of states) {
      const t = visualTargets(s);
      for (const k of ['energy', 'spin', 'flow', 'attract', 'expand', 'audioGain', 'pathways'] as const) { expect(t[k]).toBeGreaterThanOrEqual(0); expect(t[k]).toBeLessThanOrEqual(1); }
      expect(t.tint).toBeGreaterThanOrEqual(-1); expect(t.tint).toBeLessThanOrEqual(1);
    }
  });
  it('only listening and speaking react to audio', () => {
    expect(visualTargets('listening').audioGain).toBeGreaterThan(0);
    expect(visualTargets('speaking').audioGain).toBeGreaterThan(0);
    expect(visualTargets('idle').audioGain).toBe(0);
    expect(visualTargets('thinking').audioGain).toBe(0);
  });
  it('research expands the network, errors desaturate, sleep drops fps', () => {
    expect(visualTargets('executing', 'research').expand).toBeGreaterThan(0.5);
    expect(visualTargets('idle', 'error').tint).toBe(-1);
    expect(visualTargets('error').tint).toBe(-1);
    const sleep = visualTargets('idle', 'none', true);
    expect(sleep.fps).toBeLessThanOrEqual(10); expect(sleep.label).toBe('Tidur');
    // sleeping never overrides real activity
    expect(visualTargets('thinking', 'none', true).label).toBe('Berpikir');
  });
  it('derives activity from real step events', () => {
    expect(activityFromStep(null)).toBe('none');
    expect(activityFromStep({ label: 'Mencari sumber riset', status: 'running' })).toBe('research');
    expect(activityFromStep({ label: 'Membuka Gmail', status: 'running' })).toBe('tool');
    expect(activityFromStep({ label: 'x', status: 'failed' })).toBe('error');
    expect(activityFromStep({ label: 'x', status: 'success' })).toBe('success');
  });
  it('amplitude is safe for missing/garbage audio and bounded', () => {
    expect(amplitude(undefined).level).toBe(0);
    expect(amplitude([NaN, Infinity, -5]).level).toBe(0);
    expect(amplitude([1, 1, 1, 1]).level).toBe(1);
    expect(amplitude([0.2, 0.2, 0.8, 0.8]).high).toBeGreaterThan(amplitude([0.2, 0.2, 0.8, 0.8]).low);
  });
  it('smoothing is frame-rate independent', () => {
    let a = 0; for (let i = 0; i < 60; i++) a = approach(a, 1, 1 / 60);
    let b = 0; for (let i = 0; i < 30; i++) b = approach(b, 1, 1 / 30);
    expect(Math.abs(a - b)).toBeLessThan(1e-9);
  });
});

describe('avatar signals from real owner-facing events (P4)', () => {
  it('a waiting Guardian approval outranks the running step and draws particles in', () => {
    const t = visualTargets('executing', 'tool', false, { approval: 'waiting' });
    expect(t.label).toBe('Menunggu izinmu');
    expect(t.attract).toBeGreaterThan(visualTargets('executing', 'tool').attract);
    expect(t.audioGain).toBe(0);
  });
  it('level 4 is stronger than an ordinary approval', () => {
    const w = visualTargets('idle', 'none', false, { approval: 'waiting' }), c = visualTargets('idle', 'none', false, { approval: 'critical' });
    expect(c.energy).toBeGreaterThan(w.energy); expect(c.tint).toBeGreaterThan(w.tint); expect(c.label).toMatch(/level 4/);
  });
  it('Emergency Stop outranks everything, even a waiting approval and sleep', () => {
    const t = visualTargets('speaking', 'research', true, { approval: 'critical', locked: true });
    expect(t).toMatchObject({ spin: 0, flow: 0, pathways: 0, tint: -1, fps: 10 });
    expect(t.label).toMatch(/Emergency Stop/);
  });
  it('without signals nothing changes', () => {
    for (const s of ['idle', 'thinking', 'error'] as const) expect(visualTargets(s, 'none', false, {})).toEqual(visualTargets(s));
  });
});

describe('adaptive quality', () => {
  it('falls back to static without WebGL or when requested', () => {
    expect(pickQuality('auto', cap({ webgl: false, webgl2: false }), false).tier).toBe('static');
    expect(pickQuality('static', cap(), false).tier).toBe('static');
  });
  it('picks low for software renderers and weak devices, high for capable GPUs', () => {
    expect(pickQuality('auto', cap({ software: true, renderer: 'SwiftShader' }), false).tier).toBe('low');
    expect(pickQuality('auto', cap({ cores: 2 }), false).tier).toBe('low');
    expect(pickQuality('auto', cap({ renderer: 'Intel(R) UHD Graphics 620' }), false).tier).toBe('balanced');
    expect(pickQuality('auto', cap(), false).tier).toBe('high');
    // RC35 mode hemat: MacBook Air 2015 (Intel HD Graphics 6000, 4 threads) gets the light profile.
    expect(pickQuality('auto', cap({ renderer: 'ANGLE (Intel Inc., Intel(R) HD Graphics 6000, OpenGL 4.1)', cores: 4 }), false).tier).toBe('low');
    expect(oldIntelGpu('Intel Iris Graphics 6100')).toBe(true);
    expect(oldIntelGpu('Intel(R) UHD Graphics 620')).toBe(false);
    expect(oldIntelGpu('Intel(R) HD Graphics 520')).toBe(true);
  });
  it('respects reduced motion', () => {
    expect(pickQuality('auto', cap(), true).tier).toBe('low');
    expect(pickQuality('high', cap(), true).tier).toBe('balanced');
  });
  it('steps down only when frames exceed the budget', () => {
    expect(adaptTier('high', 16, 60)).toBe('high');
    expect(adaptTier('high', 40, 60)).toBe('balanced');
    expect(adaptTier('balanced', 40, 60)).toBe('low');
    expect(adaptTier('low', 200, 30)).toBe('low');
  });
  it('profiles get cheaper per tier', () => {
    expect(PROFILES.high.particles).toBeGreaterThan(PROFILES.balanced.particles);
    expect(PROFILES.balanced.particles).toBeGreaterThan(PROFILES.low.particles);
    expect(PROFILES.static.fpsCap).toBe(0);
  });
});

describe('procedural avatar geometry', () => {
  it('is deterministic and fills the requested budget', () => {
    const a = buildAvatar(4000), b = buildAvatar(4000);
    expect(a.count).toBe(4000);
    expect(Array.from(a.positions.slice(0, 30))).toEqual(Array.from(b.positions.slice(0, 30)));
    expect(a.positions.every(Number.isFinite)).toBe(true);
  });
  it('has masculine proportions: jaw wider than the chin point, nose projects forward', () => {
    const jawSide = headRadius(0.75, -0.55, 0.37);
    const nose = headRadius(0, -0.2, 0.98);
    const cheek = headRadius(0.3, -0.2, 0.93);
    expect(nose).toBeGreaterThan(cheek);
    expect(jawSide).toBeGreaterThan(0.7);
  });
  it('marks jaw points for speech motion and builds a contour wireframe', () => {
    const a = buildAvatar(6000);
    expect(Array.from(a.jaw).some((j) => j > 0.5)).toBe(true);
    const w = buildAvatarWire(10, 40);
    expect(w.count % 2).toBe(0);
    expect(w.jaw.length).toBe(w.count);
  });
});

import { pickMacVoice } from '../electron/local-voice';
describe('macOS Indonesian voice selection', () => {
  const listing = ['Alex                en_US    # Most people recognize me by my voice.', 'Damayanti           id_ID    # Halo, nama saya Damayanti.', 'Daniel              en_GB    # Hello, my name is Daniel.', 'Thomas              fr_FR    # Bonjour'].join('\n');
  it('picks an id_ID voice for Indonesian instead of the English default', () => {
    expect(pickMacVoice(listing, 'id')).toBe('Damayanti');
    expect(pickMacVoice(listing, 'en')).toBe('Alex');
    expect(pickMacVoice('Thomas fr_FR # Bonjour', 'id')).toBeUndefined();
  });
});

import { visualCommand } from '../electron/visual-intelligence';
describe('natural screen questions route to one-shot screen analysis', () => {
  it('understands casual Indonesian and English', () => {
    expect(visualCommand('Apa yang lagi gue liatin nih Bud? Jelasin coba')).toEqual({ kind: 'analyze', mode: 'describe' });
    expect(visualCommand('bud, gue lagi liat apa sih')).toEqual({ kind: 'analyze', mode: 'describe' });
    expect(visualCommand('what am I looking at')).toEqual({ kind: 'analyze', mode: 'describe' });
    expect(visualCommand('bacain tulisan di layar dong')).toEqual({ kind: 'analyze', mode: 'read' });
    expect(visualCommand('ada error apa di layar gue')).toEqual({ kind: 'analyze', mode: 'error' });
  });
  it('ignores unrelated or chained requests', () => {
    expect(visualCommand('apa itu vision')).toBeUndefined();
    expect(visualCommand('baca teks layar lalu kirim')).toBeUndefined();
    expect(visualCommand('beli monitor baru yang bagus apa')).toBeUndefined();
    expect(visualCommand('jelasin cara kerja bronkoskopi')).toBeUndefined();
  });
});
