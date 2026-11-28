/**
 * ABUD Home service: owns the encrypted home configuration, the active adapter (Home Assistant
 * or the labelled simulator), the device cache, and the chat fast path for household commands.
 */
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { Device } from '../../shared/home/model';
import { parseHomeCommand } from '../../shared/home/nlu';
import { SafetyEngine, type HomeAccess, type HouseholdLimits, type Principal } from '../../shared/home/policy';
import { HomeExecutor, describeOutcomes, type Confirm, type HomeAdapter, type HomeScene } from '../../shared/home/executor';
import { SimulatorAdapter, sampleScenes } from '../../shared/home/simulator';
import { HomeAssistantAdapter, validateHaUrl } from './home-assistant';
import { describeTrigger, dueRoutines, parseRoutine, type HomeRoutine } from '../../shared/home/routines';
import { DemoRecorder, demoCommand } from '../../shared/home/demonstration';
import { energyCost, energySummary, formatEnergy, isEnergyQuestion, type EnergySummary } from '../../shared/home/energy';

export type Vault = { available: () => boolean; encrypt: (s: string) => Buffer; decrypt: (b: Buffer) => string };
export interface HomeConfig {
  version: 1;
  mode: 'off' | 'home-assistant' | 'simulator';
  haUrl?: string;
  haToken?: string;
  limits: HouseholdLimits;
  scenes: HomeScene[];
  aliases: Record<string, string[]>; // deviceId → extra names
  routines?: HomeRoutine[];
}
const DEFAULT: HomeConfig = { version: 1, mode: 'off', limits: { remoteEnabled: false, climate: { min: 18, max: 28 } }, scenes: [], aliases: {} };

export interface HomeStatus {
  mode: HomeConfig['mode']; simulated: boolean; connected: boolean; message: string;
  haUrl?: string; devices: Device[]; scenes: { id: string; name: string; steps: number }[]; updatedAt: number;
  limits: HouseholdLimits; aliases: Record<string, string[]>;
  routines: (HomeRoutine & { when: string })[];
  energy: EnergySummary;
  energyCost?: ReturnType<typeof energyCost>; tariff: number;
}

export class HomeService {
  private config: HomeConfig;
  private adapter?: HomeAdapter;
  private safety = new SafetyEngine();
  private cache: Device[] = [];
  private cachedAt = 0;
  private lastError = '';
  /** Owner-entered electricity tariff (Rp/kWh); 0 = not set. */
  tariff = 0;
  constructor(private file: string, private vault: Vault) {
    this.config = this.load();
    this.adapter = this.makeAdapter();
  }

  private load(): HomeConfig {
    if (!existsSync(this.file) || !this.vault.available()) return structuredClone(DEFAULT);
    try {
      const raw = JSON.parse(this.vault.decrypt(readFileSync(this.file))) as HomeConfig;
      if (raw?.version !== 1) throw Error();
      return { ...structuredClone(DEFAULT), ...raw };
    } catch { return structuredClone(DEFAULT); }
  }
  private save() {
    if (!this.vault.available()) throw Error('Enkripsi OS tidak tersedia; konfigurasi rumah tidak disimpan.');
    const tmp = this.file + '.' + randomUUID() + '.tmp';
    try { writeFileSync(tmp, this.vault.encrypt(JSON.stringify(this.config)), { mode: 0o600, flag: 'wx' }); renameSync(tmp, this.file); } finally { rmSync(tmp, { force: true }); }
  }
  private makeAdapter(): HomeAdapter | undefined {
    if (this.config.mode === 'simulator') return new SimulatorAdapter();
    if (this.config.mode === 'home-assistant' && this.config.haUrl && this.config.haToken) return new HomeAssistantAdapter(this.config.haUrl, this.config.haToken);
    return undefined;
  }
  get enabled() { return !!this.adapter; }
  private demo = new DemoRecorder();
  /** Built-in simulator scenes plus scenes the owner taught by demonstration. */
  private scenes(): HomeScene[] { return this.config.mode === 'simulator' ? [...sampleScenes(), ...this.config.scenes.filter((x) => x.id.startsWith('taught:'))] : this.config.scenes; }
  deleteScene(id: string) { if (!id.startsWith('taught:')) throw Error('Hanya scene hasil demonstrasi yang bisa dihapus di sini.'); this.config = { ...this.config, scenes: this.config.scenes.filter((x) => x.id !== id) }; this.save(); }

  async connectHomeAssistant(url: string, token: string, signal?: AbortSignal) {
    const origin = validateHaUrl(url);
    if (!/^[A-Za-z0-9._-]{20,1000}$/.test(token.trim())) throw Error('Token tidak valid. Salin long-lived access token dari profil Home Assistant.');
    const probe = new HomeAssistantAdapter(origin, token.trim());
    await probe.ping(signal);
    const devices = await probe.list(signal);
    this.config = { ...this.config, mode: 'home-assistant', haUrl: origin, haToken: token.trim() };
    this.save();
    this.adapter = probe; this.cache = devices; this.cachedAt = Date.now(); this.lastError = '';
    return this.status();
  }
  setSimulator(on: boolean) {
    this.config = { ...this.config, mode: on ? 'simulator' : this.config.haToken ? 'home-assistant' : 'off' };
    this.save(); this.adapter = this.makeAdapter(); this.cache = []; this.cachedAt = 0;
  }
  disconnect() {
    this.config = { ...structuredClone(DEFAULT), limits: this.config.limits };
    this.save(); this.adapter = undefined; this.cache = []; this.cachedAt = 0;
  }
  setLimits(limits: HouseholdLimits) {
    if (limits.climate && !(limits.climate.min >= 16 && limits.climate.max <= 32 && limits.climate.min < limits.climate.max)) throw Error('Rentang suhu harus di antara 16–32 °C dan minimum lebih kecil dari maksimum.');
    if (limits.maxVolume !== undefined && !(limits.maxVolume >= 0 && limits.maxVolume <= 100)) throw Error('Volume maksimum 0–100.');
    this.config = { ...this.config, limits: { ...limits, excluded: limits.excluded ?? this.config.limits.excluded } }; this.save();
  }
  setRoutineEnabled(id: string, enabled: boolean) { this.updateRoutines((rs) => rs.map((r) => (r.id === id ? { ...r, enabled } : r))); }
  deleteRoutine(id: string) { this.updateRoutines((rs) => rs.filter((r) => r.id !== id)); }
  private updateRoutines(fn: (rs: HomeRoutine[]) => HomeRoutine[]) {
    const before = this.config.routines ?? [], after = fn(before);
    if (after.length === before.length && after.every((r, i) => r === before[i])) throw Error('Rutinitas tidak ditemukan.');
    this.config = { ...this.config, routines: after }; this.save();
  }
  private routineTick = Date.now();
  /**
   * Runs routines that became due since the last tick, as the owner on the local network with origin
   * 'routine' (the safety engine refuses high-risk steps; nothing that needs a confirmation runs).
   * Returns a line per routine for logging/notification.
   */
  async runDueRoutines(now = Date.now(), signal?: AbortSignal): Promise<string[]> {
    const since = this.routineTick; this.routineTick = now;
    if (!this.adapter || !(this.config.routines ?? []).length) return [];
    const { due, missed } = dueRoutines(this.config.routines!, since, now);
    const lines: string[] = [], results = new Map<string, { at: number; text: string }>();
    for (const r of missed) results.set(r.id, { at: now, text: 'Terlewat (PC tidur atau ABUD tertutup); tidak dikejar.' });
    for (const r of due) {
      try {
        const registry = await this.devices(signal, 0);
        const ex = new HomeExecutor(this.adapter, this.safety);
        const out = await ex.run(r.steps, registry, this.principal(false), this.config.limits, 'routine', async () => false, signal);
        const text = describeOutcomes(out, registry, !this.adapter.real);
        results.set(r.id, { at: now, text }); lines.push(`${r.name}:\n${text}`);
      } catch (e) {
        const text = 'Gagal: ' + (e instanceof Error ? e.message : 'gateway rumah tidak dapat dihubungi') + '. Tidak dicoba ulang.';
        results.set(r.id, { at: now, text }); lines.push(`${r.name}: ${text}`);
      }
    }
    if (results.size) {
      this.config = { ...this.config, routines: (this.config.routines ?? []).map((r) => (results.has(r.id) ? { ...r, lastRunAt: results.get(r.id)!.at, lastResult: results.get(r.id)!.text } : r)) };
      this.save(); this.cachedAt = 0;
    }
    return lines;
  }
  /** Household memory: extra names people use for a device ("lampu dekat TV"). Applied on the next refresh. */
  setAliases(deviceId: string, aliases: string[]) {
    const clean = [...new Set(aliases.map((a) => a.trim().toLowerCase().replace(/\s+/g, ' ')).filter((a) => a.length >= 2 && a.length <= 40 && /^[\p{L}\p{N} ]+$/u.test(a)))].slice(0, 8);
    const next = { ...this.config.aliases };
    if (clean.length) next[deviceId] = clean; else delete next[deviceId];
    this.config = { ...this.config, aliases: next }; this.save(); this.cachedAt = 0;
  }

  async devices(signal?: AbortSignal, maxAgeMs = 15_000): Promise<Device[]> {
    if (!this.adapter) return [];
    if (Date.now() - this.cachedAt < maxAgeMs && this.cache.length) return this.cache;
    try {
      const list = await this.adapter.list(signal);
      this.cache = list.map((d) => ({ ...d, aliases: [...d.aliases, ...(this.config.aliases[d.id] ?? [])] }));
      this.cachedAt = Date.now(); this.lastError = '';
    } catch (e) { this.lastError = e instanceof Error ? e.message : 'Gateway rumah tidak dapat dihubungi.'; throw e; }
    return this.cache;
  }

  async status(signal?: AbortSignal): Promise<HomeStatus> {
    let devices: Device[] = [];
    if (this.adapter) { try { devices = await this.devices(signal); } catch { /* reported via lastError */ } }
    return {
      mode: this.config.mode, simulated: this.config.mode === 'simulator', connected: !!this.adapter && !this.lastError,
      message: !this.adapter ? 'Belum terhubung ke gateway rumah.' : this.lastError || (this.config.mode === 'simulator' ? 'Mode simulasi: perangkat contoh, bukan perangkat nyata.' : `${devices.length} entitas dari Home Assistant.`),
      haUrl: this.config.haUrl, devices, scenes: this.scenes().map((s) => ({ id: s.id, name: s.name, steps: s.steps.length })), updatedAt: this.cachedAt,
      limits: structuredClone(this.config.limits), aliases: structuredClone(this.config.aliases),
      routines: (this.config.routines ?? []).map((r) => ({ ...structuredClone(r), when: describeTrigger(r.trigger) })),
      energy: energySummary(devices), tariff: this.tariff, energyCost: energyCost(energySummary(devices), this.tariff),
    };
  }

  private principal(remote: boolean): Principal { return { id: 'owner', role: 'owner', remote }; }
  /** The owner at the desktop. */
  static readonly OWNER: HomeAccess = { read: true, principal: { id: 'owner', role: 'owner', remote: false } };

  /** Dashboard control: one explicit action by the owner on the desktop. */
  async act(deviceId: string, action: Device['actions'][number]['name'], params: Record<string, number | string | boolean> | undefined, confirm: Confirm, signal?: AbortSignal) {
    if (!this.adapter) throw Error('Hubungkan gateway rumah dahulu.');
    const registry = await this.devices(signal, 0);
    const ex = new HomeExecutor(this.adapter, this.safety);
    const out = await ex.run([{ deviceId, action, params }], registry, this.principal(false), this.config.limits, 'dashboard', confirm, signal);
    this.cachedAt = 0;
    return { outcomes: out, text: describeOutcomes(out, registry, !this.adapter.real) };
  }

  /**
   * Chat/voice fast path. Returns undefined when the text is not a household command, so the
   * normal assistant handles it. Never calls a model.
   */
  async handle(text: string, origin: 'chat' | 'voice', access: HomeAccess, confirm: Confirm, signal?: AbortSignal): Promise<string | undefined> {
    if (!this.adapter) return undefined;
    const who = access.principal, remote = !!who?.remote;
    let registry: Device[];
    try { registry = await this.devices(signal); }
    catch (e) {
      // Only claim the command if it clearly names a home device; otherwise let the assistant answer.
      return parseHomeCommand(text, this.cache, this.scenes()) ? 'Gateway rumah tidak dapat dihubungi: ' + (e instanceof Error ? e.message : '') + ' Tidak ada perangkat yang diubah.' : undefined;
    }
    const sim = !this.adapter.real ? '[SIMULASI · bukan perangkat nyata]\n' : '';
    if (isEnergyQuestion(text) && registry.some((d) => d.state.powerW !== undefined || d.state.energyKwh !== undefined || d.category === 'sensor')) {
      if (!access.read) return sim + 'Perangkat ini tidak punya izin ABUD Home.';
      return sim + formatEnergy(energySummary(registry), this.adapter.provider, this.tariff);
    }
    const demo = demoCommand(text);
    if (demo) {
      if (who?.id !== 'owner' || remote) return sim + 'Demonstrasi hanya bisa direkam oleh pemilik di PC.';
      if (demo.kind === 'start') { this.demo.start(); return sim + 'Mulai merekam. Beri perintah rumah satu per satu seperti biasa (misalnya "matikan lampu ruang tengah", "AC kamar 25 derajat"). Setiap langkah tetap dijalankan dan diperiksa. Setelah selesai, katakan "simpan sebagai <nama>", atau "batal rekam". Aksi berisiko tinggi seperti membuka kunci tidak ikut direkam.'; }
      if (demo.kind === 'cancel') { const n = this.demo.count; this.demo.cancel(); return sim + (n ? `Rekaman dibatalkan (${n} langkah dibuang).` : 'Tidak ada rekaman yang berjalan.'); }
      if (demo.kind === 'status') return sim + (this.demo.active ? `Sedang merekam: ${this.demo.count} langkah.` : 'Tidak ada rekaman yang berjalan.');
      if (!this.demo.active) return sim + 'Belum ada rekaman. Katakan "mulai rekam" dulu.';
      const scene = this.demo.finish(demo.name, this.scenes());
      if (!scene) return sim + 'Rekaman masih kosong. Beri perintah rumah dulu, lalu simpan.';
      const preview = scene.steps.map((x) => `• ${registry.find((d) => d.id === x.deviceId)?.name ?? x.deviceId}: ${x.action}${x.params ? ' ' + JSON.stringify(x.params) : ''}`).join('\n');
      if (!(await confirm({ title: 'Simpan scene: ' + scene.name, detail: preview + '\n\nScene dijalankan dengan menyebut namanya, selalu dengan pratinjau dan konfirmasi.', risk: 'scene' }))) return sim + 'Scene tidak disimpan.';
      this.config = { ...this.config, scenes: [...this.config.scenes, scene].slice(-30) }; this.save();
      return sim + `Scene disimpan: ${scene.name} (${scene.steps.length} langkah).\n${preview}\nJalankan dengan "jalankan ${scene.name.toLowerCase()}".`;
    }
    const routine = parseRoutine(text, registry, this.scenes());
    if (routine) {
      if (!access.read) return sim + 'Perangkat ini tidak punya izin ABUD Home.';
      if (routine.kind === 'unsupported') return sim + routine.reason;
      if (routine.kind === 'clarify') return sim + routine.question + '\n' + routine.options.map((o, i) => `${i + 1}. ${o.label}`).join('\n') + '\nSebutkan nama perangkatnya.';
      // Only the owner at the PC creates routines: they run unattended later.
      if (who?.id !== 'owner' || remote) return sim + 'Rutinitas rumah hanya bisa dibuat oleh pemilik di PC.';
      const preview = routine.steps.map((s) => `• ${registry.find((d) => d.id === s.deviceId)?.name ?? s.deviceId}: ${s.action}${s.params ? ' ' + JSON.stringify(s.params) : ''}`).join('\n');
      if (!routine.steps.length) return sim + 'Rutinitas ini tidak punya langkah yang bisa dijalankan.';
      if (!(await confirm({ title: 'Simpan rutinitas: ' + routine.summary, detail: preview + '\n\nBerjalan otomatis di PC ini saat ABUD terbuka. Tidak menjalankan aksi berisiko tinggi; jadwal yang terlewat tidak dikejar.', risk: 'routine' }))) return sim + 'Rutinitas tidak disimpan.';
      const r: HomeRoutine = { id: randomUUID(), name: routine.summary, trigger: routine.trigger, steps: routine.steps, sceneId: routine.sceneId, enabled: true, createdAt: Date.now() };
      this.config = { ...this.config, routines: [...(this.config.routines ?? []), r].slice(-50) }; this.save();
      return sim + `Rutinitas disimpan: ${r.name}.\n${preview}\nKelola di tab Home.`;
    }
    const intent = parseHomeCommand(text, registry, this.scenes());
    if (!intent) return undefined;
    if (!access.read) return sim + 'Perangkat ini tidak punya izin ABUD Home. Pemilik bisa memberinya di PC (Pengaturan → Mobile → Perangkat tepercaya).';
    if (!who && intent.kind !== 'query' && intent.kind !== 'clarify' && intent.kind !== 'unsupported') return sim + 'Perangkat ini hanya boleh melihat status rumah. Tidak ada perangkat yang diubah.';
    if (intent.kind === 'unsupported') return sim + intent.reason;
    if (intent.kind === 'clarify') return sim + intent.question + '\n' + intent.options.map((o, i) => `${i + 1}. ${o.label}`).join('\n') + '\nSebutkan nama perangkatnya.';
    if (intent.kind === 'query') {
      let list = registry.filter((d) => d.category !== 'sensor');
      if (intent.room) list = list.filter((d) => d.room === intent.room);
      if (intent.category) list = list.filter((d) => d.category === intent.category);
      if (intent.filter === 'unavailable') list = registry.filter((d) => !d.available);
      else list = list.filter((d) => d.available && d.state.on === true);
      const age = Math.round((Date.now() - this.cachedAt) / 1000);
      return sim + (list.length ? (intent.filter === 'unavailable' ? 'Perangkat tidak terhubung:\n' : 'Masih menyala:\n') + list.map((d) => `• ${d.name}${d.room ? ' (' + d.room + ')' : ''}`).join('\n') : intent.filter === 'unavailable' ? 'Semua perangkat terhubung.' : 'Tidak ada perangkat yang menyala.') + `\nData status ${age} detik lalu dari ${this.adapter.provider}.`;
    }
    const ex = new HomeExecutor(this.adapter, this.safety);
    if (intent.kind === 'scene') {
      const scene = this.scenes().find((s) => s.id === intent.sceneId)!;
      // Scenes always show their exact steps and need one confirmation before running.
      const preview = scene.steps.map((s) => `• ${registry.find((d) => d.id === s.deviceId)?.name ?? s.deviceId}: ${s.action}${s.params ? ' ' + JSON.stringify(s.params) : ''}`).join('\n');
      if (!(await confirm({ title: scene.name, detail: preview, risk: 'scene' }))) return sim + `${scene.name} dibatalkan. Tidak ada perangkat yang diubah.`;
      const out = await ex.run(scene.steps, registry, who!, this.config.limits, 'scene', confirm, signal);
      this.cachedAt = 0;
      return `${scene.name}:\n` + describeOutcomes(out, registry, !this.adapter.real);
    }
    const out = await ex.run(intent.actions, registry, who!, this.config.limits, remote ? 'remote' : origin, confirm, signal);
    this.cachedAt = 0;
    let note = '';
    if (this.demo.active && who?.id === 'owner' && !remote) {
      // Only steps that actually ran are learned; rejected or failed ones are not.
      const ok = intent.actions.filter((a) => out.some((o) => o.deviceId === a.deviceId && o.action === a.action && (o.status === 'verified' || o.status === 'reported')));
      const refused = this.demo.record(ok, registry);
      note = `\n(Direkam: ${this.demo.count} langkah${refused.length ? '; tidak direkam karena berisiko tinggi: ' + refused.join(', ') : ''}.)`;
    }
    return describeOutcomes(out, registry, !this.adapter.real) + note;
  }
}
