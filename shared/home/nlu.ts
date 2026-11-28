/**
 * Household command understanding (Indonesian + English, informal).
 *
 * Deterministic and registry-grounded: device words, rooms and aliases are resolved against the
 * real device registry, so "lampu dekat TV" or "AC kamar" map to concrete devices or to a
 * clarifying question. No LLM call is needed for ordinary household commands.
 */
import type { ActionName, Device, DeviceCategory } from './model';

export interface Scene { id: string; name: string; aliases: string[] }
export type PlannedAction = { deviceId: string; action: ActionName; params?: Record<string, number | string | boolean> };
export type HomeIntent =
  | { kind: 'actions'; actions: PlannedAction[]; summary: string }
  | { kind: 'scene'; sceneId: string; name: string }
  | { kind: 'query'; filter: 'on' | 'unavailable' | 'all'; room?: string; category?: DeviceCategory }
  | { kind: 'clarify'; question: string; options: { id: string; label: string }[] }
  | { kind: 'unsupported'; reason: string };

const NUMBER_WORDS: Record<string, string> = { satu: '1', dua: '2', tiga: '3', empat: '4', lima: '5', one: '1', two: '2', three: '3' };
export function normalizeHome(raw: string): string {
  return raw.normalize('NFKC').toLowerCase()
    .replace(/^(?:\s*(?:bud|abud|hey|halo|oke|ok|tolong|coba|dong|please)[,\s]+)+/g, '')
    .replace(/\b(satu|dua|tiga|empat|lima|one|two|three)\b/g, (w) => NUMBER_WORDS[w])
    .replace(/[!?.,]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const CATEGORY_WORDS: [DeviceCategory, RegExp][] = [
  ['climate', /\b(?:ac|a\/c|air ?con(?:ditioner)?|pendingin(?: ruangan)?|termostat|thermostat)\b/],
  ['tv', /\b(?:tv|televisi|tivi|telivisi|television)\b/],
  ['light', /\b(?:lampu|light|lights|lamp|penerangan)\b/],
  ['fan', /\b(?:kipas(?: angin)?|fan)\b/],
  ['cover', /\b(?:gorden|gordin|tirai|curtain|blind|blinds|kerai)\b/],
  ['speaker', /\b(?:speaker|soundbar|sound ?system)\b/],
  ['plug', /\b(?:stop ?kontak|colokan|plug|smart ?plug)\b/],
  ['vacuum', /\b(?:robot (?:vacuum|vakum|penyedot)|vacuum|vakum)\b/],
  ['lock', /\b(?:kunci(?: pintu)?|smart ?lock|lock)\b/],
  ['camera', /\b(?:cctv|kamera|camera)\b/],
];
const ON = /\b(?:nyala(?:in|kan)?|hidup(?:in|kan)|aktif(?:in|kan)|turn on|switch on|on-?kan|buka(?:in)?(?= (?:tv|televisi)))\b/;
const OFF = /\b(?:mati(?:in|kan)?|padam(?:in|kan)?|turn off|switch off|off-?kan)\b/;

function roomOf(t: string, devices: Device[]): string | undefined {
  const rooms = [...new Set(devices.map((d) => d.room).filter((r): r is string => !!r))].sort((a, b) => b.length - a.length);
  const norm = (r: string) => normalizeHome(r);
  // Exact room name, then common Indonesian room words ("kamar" also matches "kamar tidur").
  const direct = rooms.find((r) => t.includes(norm(r)));
  if (direct) return direct;
  const words: [RegExp, RegExp][] = [
    [/\bkamar(?: tidur| gw| gue| aku| saya)?\b|\bbedroom\b/, /kamar|bedroom/], [/\bruang (?:tengah|keluarga)\b|\bliving ?room\b/, /tengah|keluarga|living/],
    [/\bruang tamu\b/, /tamu/], [/\bruang kerja\b|\bworkroom\b|\bstudy\b/, /kerja|work|study/], [/\bdapur\b|\bkitchen\b/, /dapur|kitchen/],
    [/\bteras\b|\bporch\b/, /teras|porch/], [/\bgarasi\b|\bgarage\b/, /garasi|garage/], [/\btaman\b|\bgarden\b/, /taman|garden/],
    [/\bkamar mandi\b|\bbathroom\b/, /mandi|bath/],
  ];
  for (const [said, room] of words) {
    const m = said.exec(t);
    if (!m) continue;
    const hit = rooms.filter((r) => room.test(norm(r)));
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) return hit.find((r) => norm(r) === normalizeHome(m[0])) ?? hit[0];
  }
  return undefined;
}

function aliasMatch(raw: string, devices: Device[]): Device[] {
  // Filler words do not change which device is meant ("lampu yang dekat tv" = "lampu dekat tv").
  const t = raw.replace(/\b(?:yang|di|nya)\b/g, ' ').replace(/\s+/g, ' ');
  const hits = devices.filter((d) => [d.name, ...d.aliases].some((a) => a.length >= 3 && t.includes(normalizeHome(a))));
  // Prefer the longest alias match ("lampu dekat tv" over "lampu").
  const len = (d: Device) => Math.max(...[d.name, ...d.aliases].filter((a) => t.includes(normalizeHome(a))).map((a) => a.length));
  const best = hits.length ? Math.max(...hits.map(len)) : 0;
  return hits.filter((d) => len(d) === best);
}

function firstCategory(t: string): DeviceCategory | undefined {
  let best: [DeviceCategory, number] | undefined;
  for (const [c, re] of CATEGORY_WORDS) { const m = re.exec(t); if (m && (!best || m.index < best[1])) best = [c, m.index]; }
  return best?.[0];
}

function relative(t: string): number | undefined {
  if (/\b(?:lebih redup|redup(?:in|kan)?|gelap(?:in)?|kurangi (?:terang|cahaya)|dim(?:mer)?)\b/.test(t)) return -25;
  if (/\b(?:lebih terang|terang(?:in|kan)|brighter)\b/.test(t)) return 25;
  return undefined;
}

export function parseHomeCommand(raw: string, devices: Device[], scenes: Scene[] = []): HomeIntent | undefined {
  const t = normalizeHome(raw);
  if (!t || t.length > 200) return undefined;

  // Status queries.
  if (/\b(?:cek|check|lihat|apa aja|apa saja|mana aja|mana saja|which)\b.*\b(?:perangkat|device|lampu|ac|tv)\b.*\b(?:masih )?(?:nyala|menyala|hidup|on)\b/.test(t)
    || /\b(?:perangkat|device|lampu|ac|tv)\b.*\b(?:apa aja|apa saja|mana aja|mana saja|mana yang|yang mana)\b.*\b(?:nyala|menyala|hidup|on)\b/.test(t)) {
    const room = roomOf(t, devices);
    const cat = firstCategory(t);
    return { kind: 'query', filter: 'on', room, category: cat };
  }
  if (/\b(?:perangkat|device)\b.*\b(?:offline|mati koneksi|tidak terhubung|nggak konek|unavailable)\b/.test(t)) return { kind: 'query', filter: 'unavailable' };

  // Scenes by name or alias ("mode nonton film", "gw mau tidur").
  const scene = scenes.find((s) => [s.name, ...s.aliases].some((a) => t.includes(normalizeHome(a))));
  if (scene && (/\b(?:mode|scene|aktif(?:in|kan)?|jalan(?:in|kan)|nyala(?:in|kan))\b/.test(t) || scene.aliases.some((a) => t.startsWith(normalizeHome(a))))) return { kind: 'scene', sceneId: scene.id, name: scene.name };

  // The device word that comes first is the object ("lampu dekat TV" is a light, not a TV).
  const category = firstCategory(t);
  // Conditions and schedules are automations, never immediate actions ("nyalain lampu teras kalau sudah gelap").
  if (/\b(?:kalau|jika|apabila|setiap|tiap|nanti|when|if|every|whenever)\b|\bjam \d|\bpukul \d/.test(t)) {
    if (category) return { kind: 'unsupported', reason: 'Ini permintaan otomasi bersyarat atau terjadwal. Tidak gue jalankan sekarang; buat sebagai rutinitas rumah dengan pratinjau dulu.' };
    return undefined;
  }
  const byAlias = aliasMatch(t, devices);
  if (!category && !byAlias.length) return undefined; // not a household command
  const room = roomOf(t, devices);
  const all = /\b(?:semua|seluruh|all)\b/.test(t);

  let targets = byAlias.length ? byAlias : devices.filter((d) => d.category === category);
  if (category && byAlias.length) targets = byAlias.filter((d) => d.category === category).length ? byAlias.filter((d) => d.category === category) : byAlias;
  const floor = /\b(?:lantai|floor|lt) ?(\d)\b/.exec(t)?.[1];
  if (floor) targets = targets.filter((d) => d.room && new RegExp(String.raw`\b(?:lantai|floor|lt) ?${floor}\b`).test(normalizeHome(d.room)));
  else if (room) targets = targets.filter((d) => d.room === room);
  if (!targets.length) return { kind: 'unsupported', reason: `Gue belum nemu ${category ? 'perangkat itu' : 'perangkatnya'}${room ? ' di ' + room : ''} di daftar perangkat rumah.` };

  // Decide the action.
  let action: ActionName | undefined; let params: PlannedAction['params'];
  const temp = /\b(?:ke|jadi|di|suhu|set|atur)\s*(\d{2}(?:[.,]5)?)\s*(?:derajat|°c?|c\b|celsius)?/.exec(t) ?? /(\d{2}(?:[.,]5)?)\s*(?:derajat|°)/.exec(t);
  const vol = /\bvolume\b(?:[^\d]{0,10})(\d{1,3})\b/.exec(t);
  const pct = /(\d{1,3})\s*(?:%|persen)/.exec(t);
  if (/\b(?:mute|bisu(?:kan|in)?|senyap(?:kan)?)\b/.test(t)) action = 'mute', params = { muted: true };
  else if (/\b(?:unmute|bunyikan lagi|nyalain suara)\b/.test(t)) action = 'mute', params = { muted: false };
  else if (vol) action = 'set_volume', params = { volume: Number(vol[1]) };
  else if (/\b(?:kecil(?:in|kan)|pelan(?:in|kan)|turun(?:in|kan)|kurangi)\b.*\b(?:volume|suara)\b|\bvolume down\b|\b(?:volume|suara)(?:nya)? (?:kecil|pelan)(?:in)?\b/.test(t)) action = 'volume_step', params = { delta: -10 };
  else if (/\b(?:gede(?:in)?|besar(?:in|kan)|keras(?:in|kan)|naik(?:in|kan))\b.*\b(?:volume|suara)\b|\bvolume up\b/.test(t)) action = 'volume_step', params = { delta: 10 };
  else if (category === 'climate' && temp) action = 'set_temperature', params = { temperature: Number(temp[1].replace(',', '.')) };
  else if (category === 'climate' && /\b(?:lebih dingin|dingin(?:in|kan)|kepanasan|panas banget)\b/.test(t)) action = 'set_temperature', params = { delta: -1 };
  else if (category === 'climate' && /\b(?:lebih hangat|kedinginan|jangan terlalu dingin)\b/.test(t)) action = 'set_temperature', params = { delta: 1 };
  else if ((category === 'light' || targets.every((d) => d.category === 'light')) && pct) action = 'set_brightness', params = { brightness: Number(pct[1]) };
  else if (relative(t) !== undefined) action = 'set_brightness', params = { delta: relative(t)! };
  else if (category === 'cover' && /\b(?:buka(?:in|kan)?|open)\b/.test(t)) action = 'open';
  else if (category === 'cover' && /\b(?:tutup(?:in)?|close)\b/.test(t)) action = 'close';
  else if (OFF.test(t)) action = 'power_off';
  else if (ON.test(t)) action = 'power_on';
  if (!action) return undefined;

  // Several matches without "semua": ask instead of guessing.
  if (targets.length > 1 && !all && action !== 'power_off') {
    return { kind: 'clarify', question: 'Yang mana?', options: targets.slice(0, 6).map((d) => ({ id: d.id, label: d.name + (d.room ? ' · ' + d.room : '') })) };
  }
  if (targets.length > 1 && !all && action === 'power_off' && !room) {
    return { kind: 'clarify', question: 'Yang mana yang dimatikan?', options: targets.slice(0, 6).map((d) => ({ id: d.id, label: d.name + (d.room ? ' · ' + d.room : '') })) };
  }

  const actions: PlannedAction[] = [];
  for (const d of targets) {
    let p = params ? { ...params } : undefined;
    if (p && 'delta' in p) {
      const delta = Number(p.delta);
      if (action === 'set_brightness') { const cur = d.state.brightness ?? (d.state.on ? 100 : 0); p = { brightness: Math.max(1, Math.min(100, cur + delta)) }; }
      else if (action === 'set_temperature') { if (d.state.temperature === undefined) return { kind: 'unsupported', reason: `Suhu ${d.name} saat ini belum diketahui, sebutkan angkanya (mis. "AC ke 24 derajat").` }; p = { temperature: d.state.temperature + delta }; }
    }
    actions.push(p ? { deviceId: d.id, action, params: p } : { deviceId: d.id, action });
  }
  const names = targets.map((d) => d.name).join(', ');
  return { kind: 'actions', actions, summary: `${names}: ${action}` };
}
