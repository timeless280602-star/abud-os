/**
 * ABUD real-time 3D engine (Three.js / WebGL).
 *
 * Two integrated visual modes share one renderer:
 *  - 'core'   Abstract Intelligence Core: displaced crimson shell with luminous veins,
 *             wireframe lattice, orbital rings, energy pathways, GPU particle field.
 *  - 'avatar' Masculine holographic bust: procedural point cloud with scanlines and
 *             TTS-amplitude-driven jaw motion.
 *
 * Performance: FPS cap per state, adaptive DPR and tier, pause when hidden,
 * WebGL context-loss recovery, full GPU resource disposal.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CORE_VERT, CORE_FRAG, LINE_VERT, LINE_FRAG, POINTS_VERT, POINTS_FRAG, AVATAR_VERT, AVATAR_FRAG, WIRE_VERT, WIRE_FRAG } from './shaders';
import { buildAvatar, buildAvatarWire } from './avatar-geometry';
import { PROFILES, adaptTier, type QualityProfile, type Tier } from './quality';
import { approach, type VisualMode, type VisualTargets } from './visual-state';

export interface EngineOptions {
  profile: QualityProfile;
  mode: VisualMode;
  intensity: number;
  onFallback: (reason: string) => void;
  onStats?: (s: { fps: number; tier: Tier; dpr: number; drawCalls: number }) => void;
}

type Uniforms = Record<string, THREE.IUniform>;

const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export class CoreEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  private composer?: EffectComposer;
  private bloom?: UnrealBloomPass;
  private root = new THREE.Group();
  private coreGroup = new THREE.Group();
  private avatarGroup = new THREE.Group();
  private shared: Uniforms = { uTime: { value: 0 }, uEnergy: { value: 0.2 }, uAudio: { value: 0 }, uTint: { value: 0 }, uAvatarFade: { value: 0 }, uCoreFade: { value: 1 } };
  private particles?: THREE.Points;
  private pathways: THREE.LineSegments[] = [];
  private rings: THREE.Line[] = [];
  private lattice?: THREE.LineSegments;
  private avatar?: THREE.Points;
  private wire?: THREE.LineSegments;
  private glow?: THREE.Mesh;
  private disposables: { dispose: () => void }[] = [];
  private targets: VisualTargets;
  private live = { energy: 0.2, spin: 0.2, flow: 0.1, attract: 0, expand: 0, audio: 0, jaw: 0, tint: 0, pathways: 0.1, mode: 0 };
  private audio = { level: 0, low: 0, high: 0 };
  private pointer = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();
  private raf = 0;
  private last = 0;
  private accumulator = 0;
  private running = false;
  private visible = true;
  private frameTimes: number[] = [];
  private lastAdapt = 0;
  private lost = 0;
  private profile: QualityProfile;
  private dpr = 1;
  private resize: ResizeObserver;
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, private options: EngineOptions) {
    this.profile = options.profile;
    this.targets = { energy: 0.2, spin: 0.25, flow: 0.15, attract: 0, expand: 0, audioGain: 0, tint: 0, pathways: 0.15, fps: 30, label: '' };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.profile.tier !== 'low', alpha: true, powerPreference: this.profile.tier === 'high' ? 'high-performance' : 'low-power', preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping; // keep crimson crisp; ACES washes it toward coral
    this.camera.position.set(0, 0, 6.2);
    this.scene.add(this.root);
    this.root.add(this.coreGroup, this.avatarGroup);
    this.build();
    this.setMode(options.mode, true);
    canvas.addEventListener('webglcontextlost', this.onLost, false);
    canvas.addEventListener('webglcontextrestored', this.onRestored, false);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas.parentElement ?? canvas);
    this.fit();
  }

  // ---------- public API ----------
  setTargets(t: VisualTargets) { this.targets = t; if (this.running && !this.raf) this.loop(performance.now()); }
  setAudio(level: number, low = level, high = level) { this.audio = { level: clamp01(level), low: clamp01(low), high: clamp01(high) }; }
  setMode(mode: VisualMode, immediate = false) { this.modeTarget = mode === 'avatar' ? 1 : 0; if (immediate) this.live.mode = this.modeTarget; }
  setIntensity(v: number) { this.options.intensity = clamp01(v); }
  start() { if (this.disposed) return; this.running = true; if (!this.raf && this.visible) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); } }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.raf = 0; }
  renderOnce() { this.draw(0); }

  dispose() {
    if (this.disposed) return; this.disposed = true; this.stop();
    this.resize.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pointermove', this.onPointer);
    this.teardown();
    this.composer?.dispose();
    this.renderer.dispose();
  }

  // ---------- scene construction ----------

  private modeTarget = 0;

  private build() {
    const p = this.profile;
    const mat = (m: THREE.Material) => { this.disposables.push(m); return m; };
    const geo = <G extends THREE.BufferGeometry>(g: G) => { this.disposables.push(g); return g; };

    // Inner shell
    const shell = new THREE.Mesh(geo(new THREE.IcosahedronGeometry(1, Math.max(3, p.detail + 1) * 4)),
      mat(new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: CORE_VERT, fragmentShader: CORE_FRAG, extensions: { derivatives: true } as never })));
    this.coreGroup.add(shell);
    // soft glow disc behind the core (billboard; cheap substitute for heavy bloom)
    this.glow = new THREE.Mesh(geo(new THREE.PlaneGeometry(4.6, 4.6)), mat(new THREE.ShaderMaterial({
      uniforms: this.shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform float uEnergy;uniform float uAudio;uniform float uTint;varying vec2 vUv;void main(){float d=length(vUv-0.5)*2.0;float ring=exp(-pow((d-0.44)*7.0,2.0));float core=exp(-d*d*9.0);vec3 c=uTint<0.0?vec3(0.32,0.28,0.3):vec3(0.8,0.05,0.12);float k=(ring*0.35+core*0.18)*(0.35+uEnergy*0.8+uAudio*0.6);gl_FragColor=vec4(c,k);}',
    })));
    this.glow.position.z = -0.6; this.scene.add(this.glow);

    // Wireframe lattice
    const lat = new THREE.LineSegments(geo(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.42, 1))),
      mat(new THREE.LineBasicMaterial({ color: 0x8f1424, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.lattice = lat; this.coreGroup.add(lat);

    // Orbital rings with tick marks
    const ringMat = (o: number) => mat(new THREE.LineBasicMaterial({ color: 0xd11f35, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }));
    [[1.85, 0.36, 0.2], [2.05, -0.5, 0.12], [2.3, 1.2, 0.08]].forEach(([r, tilt, o], i) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 256; k++) { const a = (k / 256) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
      const ring = new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(pts)), ringMat(o));
      ring.rotation.x = Math.PI / 2 + tilt; ring.rotation.z = i * 0.7; this.rings.push(ring); this.coreGroup.add(ring);
    });

    // Energy pathways: great-circle arcs with a travelling pulse
    const lineMat = mat(new THREE.ShaderMaterial({ uniforms: { ...this.shared, uRate: { value: 0.2 }, uOpacity: { value: 0.5 } }, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const rand = mulberry(11);
    for (let i = 0; i < p.pathways; i++) {
      const a = randomUnit(rand), b = randomUnit(rand); const pts: number[] = []; const prog: number[] = [];
      const steps = 48; const r = 1.18 + rand() * 0.35;
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        for (const t of [t0, t1]) { const v = slerp(a, b, t).multiplyScalar(r + Math.sin(t * Math.PI) * 0.35); pts.push(v.x, v.y, v.z); prog.push(t); }
      }
      const g = geo(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.setAttribute('aProgress', new THREE.Float32BufferAttribute(prog, 1));
      const m = lineMat.clone() as THREE.ShaderMaterial; this.disposables.push(m);
      (m.uniforms as Uniforms).uTime = { value: rand() * 10 };
      const seg = new THREE.LineSegments(g, m); this.pathways.push(seg); this.coreGroup.add(seg);
    }

    // Particle field
    if (p.particles > 0) {
      const n = p.particles; const pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const d = randomUnit(rand); const r = 1.55 + Math.pow(rand(), 1.6) * 1.9; pos.set([d.x * r, d.y * r * 0.82, d.z * r], i * 3); seed.set([rand(), rand(), rand()], i * 3); }
      const g = geo(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
      this.particles = new THREE.Points(g, mat(new THREE.ShaderMaterial({ uniforms: { ...this.shared, uFlow: { value: 0 }, uAttract: { value: 0 }, uExpand: { value: 0 }, uPixel: { value: 1 }, uSize: { value: 9 } }, vertexShader: POINTS_VERT, fragmentShader: POINTS_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      this.particles.userData.shared = true; this.coreGroup.add(this.particles);
    }

    // Holographic avatar
    if (p.avatarPoints > 0) {
      const cloud = buildAvatar(p.avatarPoints);
      const g = geo(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(cloud.positions, 3));
      g.setAttribute('aJaw', new THREE.BufferAttribute(cloud.jaw, 1));
      g.setAttribute('aSeed', new THREE.BufferAttribute(cloud.seed, 1));
      g.setAttribute('aEdge', new THREE.BufferAttribute(cloud.edge, 1));
      g.setDrawRange(0, cloud.count);
      this.avatar = new THREE.Points(g, mat(new THREE.ShaderMaterial({ uniforms: { ...this.shared, uJaw: { value: 0 }, uPixel: { value: 1 }, uSize: { value: 11 } }, vertexShader: AVATAR_VERT, fragmentShader: AVATAR_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      this.avatar.position.y = 0.35; this.avatar.scale.setScalar(1.18);
      this.avatarGroup.add(this.avatar);
      const w = buildAvatarWire(this.profile.tier === 'low' ? 16 : 20, this.profile.tier === 'low' ? 90 : 128);
      const wg = geo(new THREE.BufferGeometry());
      wg.setAttribute('position', new THREE.BufferAttribute(w.positions, 3));
      wg.setAttribute('aJaw', new THREE.BufferAttribute(w.jaw, 1));
      this.wire = new THREE.LineSegments(wg, mat(new THREE.ShaderMaterial({ uniforms: { ...this.shared, uJaw: { value: 0 } }, vertexShader: WIRE_VERT, fragmentShader: WIRE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      this.wire.position.copy(this.avatar.position); this.wire.scale.copy(this.avatar.scale);
      this.wire.visible = false; // the contour grid read as a wire ball; the point cloud + rim light carries the form
      this.avatarGroup.add(this.wire);
      // base plate rings under the bust
      for (const [r, o] of [[1.7, 0.08], [2.1, 0.04]] as const) {
        const pts: THREE.Vector3[] = []; for (let k = 0; k <= 160; k++) { const a = (k / 160) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, -2.05, Math.sin(a) * r * 0.32)); }
        this.avatarGroup.add(new THREE.Line(geo(new THREE.BufferGeometry().setFromPoints(pts)), ringMat(o)));
      }
    }

    if (p.bloom) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.6, 0.12);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
  }

  private teardown() {
    for (const d of this.disposables) d.dispose();
    if (this.glow) this.scene.remove(this.glow);
    this.disposables = []; this.pathways = []; this.rings = []; this.particles = undefined; this.avatar = undefined; this.wire = undefined; this.glow = undefined; this.lattice = undefined;
    this.coreGroup.clear(); this.avatarGroup.clear();
    this.composer?.dispose(); this.composer = undefined; this.bloom = undefined;
  }

  private rebuild(profile: QualityProfile) {
    this.profile = profile; this.teardown(); this.build(); this.fit();
  }

  // ---------- loop ----------
  private loop = (now: number) => {
    this.raf = 0;
    if (!this.running || !this.visible || this.disposed) return;
    const fps = Math.min(this.targets.fps, this.profile.fpsCap || 30);
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.accumulator += dt;
    const interval = 1 / fps;
    if (this.accumulator >= interval * 0.92) {
      const step = this.accumulator; this.accumulator = 0;
      const t0 = performance.now(); this.draw(step); this.track(performance.now() - t0, step, now);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private draw(dt: number) {
    const k = this.options.intensity;
    const t = this.targets, L = this.live;
    L.energy = approach(L.energy, t.energy * (0.5 + k * 0.7), dt, 3);
    L.spin = approach(L.spin, t.spin * (0.4 + k), dt, 2);
    L.flow = approach(L.flow, t.flow, dt, 2.5);
    L.attract = approach(L.attract, t.attract, dt, 3);
    L.expand = approach(L.expand, t.expand, dt, 2);
    L.tint = approach(L.tint, t.tint, dt, 3);
    L.pathways = approach(L.pathways, t.pathways, dt, 2);
    L.audio = approach(L.audio, this.audio.level * t.audioGain, dt, 14);
    L.jaw = approach(L.jaw, t.audioGain > 0 ? Math.min(1, this.audio.low * 2.2) : 0, dt, 18);
    L.mode = approach(L.mode, this.modeTarget, dt, 3.5);
    const u = this.shared;
    u.uTime.value += dt; u.uAvatarFade.value = smooth01((L.mode - 0.35) / 0.65); u.uCoreFade.value = 1 - smooth01(L.mode / 0.6); u.uEnergy.value = L.energy; u.uAudio.value = L.audio; u.uTint.value = L.tint;
    const time = u.uTime.value as number;
    // core transforms
    this.coreGroup.rotation.y += dt * 0.25 * L.spin;
    this.coreGroup.rotation.x = Math.sin(time * 0.17) * 0.12;
    const breathe = 1 + Math.sin(time * 0.9) * 0.012 * (1 - L.audio) + L.audio * 0.05;
    this.coreGroup.scale.setScalar((1 - L.mode * 0.6) * breathe);
    this.rings.forEach((r, i) => { r.rotation.z += dt * (0.05 + 0.08 * i) * L.spin * (i % 2 ? -1 : 1); });
    if (this.lattice) { this.lattice.rotation.y -= dt * 0.12 * L.spin; (this.lattice.material as THREE.LineBasicMaterial).opacity = (0.06 + L.energy * 0.14) * (u.uCoreFade.value as number); }
    for (const p of this.pathways) { const m = p.material as THREE.ShaderMaterial; m.uniforms.uTime.value += dt * (0.5 + L.pathways * 2); m.uniforms.uRate.value = L.pathways; m.uniforms.uOpacity.value = (0.25 + L.energy * 0.5) * (u.uCoreFade.value as number); m.uniforms.uTint.value = L.tint; }
    if (this.particles) { const m = this.particles.material as THREE.ShaderMaterial; m.uniforms.uFlow.value = L.flow; m.uniforms.uAttract.value = L.attract; m.uniforms.uExpand.value = L.expand; m.uniforms.uPixel.value = this.dpr * (this.canvas.clientHeight / 600); this.particles.visible = L.mode < 0.98; }
    this.coreGroup.visible = L.mode < 0.995;
    if (this.glow) { this.glow.scale.setScalar((1 - L.mode * 0.6) * breathe); this.glow.visible = L.mode < 0.995; }
    // avatar transforms: subtle idle motion and attention toward the pointer
    this.pointerSmooth.lerp(this.pointer, 1 - Math.exp(-3 * dt));
    if (this.avatar) {
      const m = this.avatar.material as THREE.ShaderMaterial; m.uniforms.uJaw.value = L.jaw; m.uniforms.uPixel.value = this.dpr * (this.canvas.clientHeight / 600);
      this.avatarGroup.visible = L.mode > 0.005;
      this.avatarGroup.scale.setScalar(0.6 + L.mode * 0.4);
      this.avatar.rotation.y = 0.6 + Math.sin(time * 0.21) * 0.14 + this.pointerSmooth.x * 0.3 * (0.4 + t.attract); // three-quarter view reveals brow, nose and jaw profile
      this.avatar.rotation.x = -this.pointerSmooth.y * 0.12 + Math.sin(time * 0.13) * 0.03;
      if (this.wire && this.wire.visible) { this.wire.rotation.copy(this.avatar.rotation); (this.wire.material as THREE.ShaderMaterial).uniforms.uJaw.value = L.jaw; }
    }
    // camera parallax (subtle)
    this.camera.position.x = this.pointerSmooth.x * 0.25; this.camera.position.y = this.pointerSmooth.y * 0.18; this.camera.lookAt(0, 0, 0);
    if (this.bloom) this.bloom.strength = 0.35 + L.energy * 0.45 + L.audio * 0.3;
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  private track(ms: number, dt: number, now: number) {
    this.frameTimes.push(dt * 1000); if (this.frameTimes.length > 90) this.frameTimes.shift();
    if (now - this.lastAdapt < 2500 || this.frameTimes.length < 40) return;
    this.lastAdapt = now;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    const fps = 1000 / avg;
    this.options.onStats?.({ fps: Math.round(fps), tier: this.profile.tier, dpr: this.dpr, drawCalls: this.renderer.info.render.calls });
    const cap = Math.min(this.targets.fps, this.profile.fpsCap);
    if (cap >= 30 && fps < cap * 0.6) {
      if (this.dpr > 0.8) { this.dpr = Math.max(0.75, this.dpr - 0.25); this.applyDpr(); this.frameTimes = []; return; }
      const next = adaptTier(this.profile.tier, avg, cap);
      if (next !== this.profile.tier) { this.rebuild(PROFILES[next]); this.frameTimes = []; }
    }
    void ms;
  }

  private fit() {
    const host = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.profile.dprMax, this.dpr > 0 && this.frameTimes.length ? this.dpr : 99);
    this.renderer.setSize(w, h, false);
    this.applyDpr();
    this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 46 : 38; this.camera.updateProjectionMatrix();
    if (!this.running) this.draw(0);
  }

  private applyDpr() {
    this.renderer.setPixelRatio(this.dpr);
    const s = this.renderer.getSize(new THREE.Vector2());
    this.composer?.setPixelRatio(this.dpr); this.composer?.setSize(s.x, s.y);
  }

  private onVisibility = () => {
    this.visible = document.visibilityState === 'visible';
    if (!this.visible) { cancelAnimationFrame(this.raf); this.raf = 0; } else if (this.running) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  };
  private onPointer = (e: PointerEvent) => { this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1)); };
  private onLost = (e: Event) => { e.preventDefault(); this.lost++; cancelAnimationFrame(this.raf); this.raf = 0; if (this.lost >= 3) this.options.onFallback('WebGL context hilang berulang kali'); };
  private onRestored = () => { if (this.lost >= 3 || this.disposed) return; this.rebuild(this.profile); if (this.running) this.start(); };
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
function mulberry(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function randomUnit(r: () => number) { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)); }
function slerp(a: THREE.Vector3, b: THREE.Vector3, t: number) { const d = Math.min(1, Math.max(-1, a.dot(b))); const th = Math.acos(d) * t; const rel = b.clone().sub(a.clone().multiplyScalar(d)).normalize(); return a.clone().multiplyScalar(Math.cos(th)).add(rel.multiplyScalar(Math.sin(th))); }
