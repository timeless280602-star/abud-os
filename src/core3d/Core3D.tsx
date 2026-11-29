import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CoreEngine } from './engine';
import { detectCapability, pickQuality, type QualityPref } from './quality';
import { activityFromStep, amplitude, visualTargets, type AppState, type Signals, type VisualMode } from './visual-state';

export interface Core3DProps {
  state: AppState;
  bins: number[];
  mode: VisualMode;
  quality: QualityPref;
  intensity: number;
  reducedMotion: boolean;
  step?: { label: string; status: string } | null;
  /** Guardian approval waiting / Emergency Stop, from the app's own events. */
  signals?: Signals;
  /** 2D fallback rendered when WebGL is unavailable or disabled */
  fallback: ReactNode;
  onStats?: (s: { fps: number; tier: string; dpr: number; drawCalls: number }) => void;
}

const SLEEP_AFTER_MS = 4 * 60 * 1000;

export function Core3D({ state, bins, mode, quality, intensity, reducedMotion, step, signals, fallback, onStats }: Core3DProps) {
  const approval = signals?.approval ?? 'none', locked = !!signals?.locked;
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<CoreEngine | null>(null);
  const [failed, setFailed] = useState('');
  const [sleeping, setSleeping] = useState(false);
  const [flash, setFlash] = useState<'success' | 'error' | null>(null);
  const capability = useMemo(() => detectCapability(), []);
  const profile = useMemo(() => pickQuality(quality, capability, reducedMotion), [quality, capability, reducedMotion]);
  const statsRef = useRef(onStats); statsRef.current = onStats;

  // create / recreate when the quality profile changes
  useEffect(() => {
    if (!canvas.current || profile.tier === 'static' || failed) return;
    let e: CoreEngine;
    try {
      e = new CoreEngine(canvas.current, { profile, mode, intensity, onFallback: (r) => setFailed(r), onStats: (s) => statsRef.current?.(s) });
    } catch (err) { setFailed(err instanceof Error ? err.message : 'WebGL tidak tersedia'); return; }
    engine.current = e;
    if (reducedMotion) e.renderOnce(); else e.start();
    return () => { e.dispose(); engine.current = null; };
    // mode/intensity are pushed separately to avoid rebuilding GPU resources
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, failed, reducedMotion]);

  useEffect(() => { engine.current?.setMode(mode); }, [mode]);
  useEffect(() => { engine.current?.setIntensity(reducedMotion ? Math.min(intensity, 0.3) : intensity); }, [intensity, reducedMotion]);

  // idle → sleeping after a quiet period; any state change wakes it
  useEffect(() => {
    setSleeping(false);
    if (state !== 'idle' || approval !== 'none' || locked) return;
    const id = window.setTimeout(() => setSleeping(true), SLEEP_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [state, step?.status, approval, locked]);

  // brief, honest completion/error flash driven by real task status
  const activity = activityFromStep(step);
  useEffect(() => {
    if (activity !== 'success' && activity !== 'error') return;
    setFlash(activity);
    const id = window.setTimeout(() => setFlash(null), 1400);
    return () => window.clearTimeout(id);
  }, [activity, step?.label]);

  useEffect(() => {
    const live = step && (step.status === 'running') ? activity : flash ?? 'none';
    engine.current?.setTargets(visualTargets(state, live, sleeping, { approval, locked }));
    if (reducedMotion) engine.current?.renderOnce();
  }, [state, activity, flash, sleeping, step, reducedMotion, approval, locked]);

  useEffect(() => {
    const a = amplitude(state === 'listening' || state === 'speaking' ? bins : undefined);
    engine.current?.setAudio(a.level, a.low, a.high);
  }, [bins, state]);

  const label = visualTargets(state, step?.status === 'running' ? activity : flash ?? 'none', sleeping, { approval, locked }).label;
  if (profile.tier === 'static' || failed) {
    return <div className="core3d core3d--fallback" data-reason={failed || 'static'} aria-label={`ABUD ${label}`}>{fallback}</div>;
  }
  return (
    <div className={`core3d core3d--${mode} core3d--${state}${flash ? ' core3d--' + flash : ''}${approval !== 'none' ? ' core3d--approval' : ''}${locked ? ' core3d--locked' : ''}`} data-tier={profile.tier} role="img" aria-label={`ABUD ${mode === 'avatar' ? 'avatar holografik' : 'intelligence core'}: ${label}`}>
      <canvas ref={canvas} className="core3d__canvas" />
      <div className="core3d__label" aria-hidden="true">
        <span className="core3d__state">{label}</span>
      </div>
    </div>
  );
}
