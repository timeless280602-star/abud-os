import { describe, expect, it } from 'vitest';
import { HomeAssistantAdapter, mapEntity, validateHaUrl } from '../electron/home/home-assistant';
import { HomeExecutor } from '../shared/home/executor';
import { SafetyEngine } from '../shared/home/policy';
import { parseHomeCommand } from '../shared/home/nlu';

// Fixture shaped like real Home Assistant REST responses (no live server involved).
function fakeHA() {
  const states: Record<string, any> = {
    'light.kamar': { entity_id: 'light.kamar', state: 'off', attributes: { friendly_name: 'Lampu Kamar', supported_color_modes: ['brightness'] } },
    'climate.ac_kamar': { entity_id: 'climate.ac_kamar', state: 'off', attributes: { friendly_name: 'AC Kamar', hvac_modes: ['off', 'cool', 'dry'], min_temp: 16, max_temp: 30, temperature: 26, supported_features: 1 | 128 | 256 } },
    'media_player.tv': { entity_id: 'media_player.tv', state: 'on', attributes: { friendly_name: 'TV Ruang Tengah', device_class: 'tv', volume_level: 0.3, supported_features: 4 | 8 | 128 | 256 | 1024 } },
    'lock.depan': { entity_id: 'lock.depan', state: 'locked', attributes: { friendly_name: 'Pintu Depan' } },
    'sensor.daya_ac': { entity_id: 'sensor.daya_ac', state: '812.5', attributes: { friendly_name: 'Daya AC', device_class: 'power', unit_of_measurement: 'W' } },
    'automation.x': { entity_id: 'automation.x', state: 'on', attributes: {} },
  };
  const calls: { url: string; body?: any; auth?: string }[] = [];
  const transport = (async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: path, body, auth: (init.headers as Record<string, string>).Authorization });
    if ((init.headers as Record<string, string>).Authorization !== 'Bearer good') return new Response('', { status: 401 });
    if (path === '/api/') return Response.json({ message: 'API running.' });
    if (path === '/api/states') return Response.json(Object.values(states));
    if (path === '/api/template') return new Response(JSON.stringify(body.template.includes('light.kamar') ? Object.keys(states).map((k) => (k.includes('kamar') ? 'Kamar Tidur' : k.includes('tv') ? 'Ruang Tengah' : null)) : []));
    if (path.startsWith('/api/states/')) return Response.json(states[path.slice(12)]);
    const m = /^\/api\/services\/(\w+)\/(\w+)$/.exec(path);
    if (m) {
      const s = states[body.entity_id];
      if (m[2] === 'turn_on') { s.state = m[1] === 'climate' ? 'cool' : 'on'; if (body.brightness_pct) s.attributes.brightness = Math.round(body.brightness_pct * 2.55); }
      if (m[2] === 'turn_off') s.state = 'off';
      if (m[2] === 'set_temperature') s.attributes.temperature = body.temperature;
      if (m[2] === 'volume_down') s.attributes.volume_level = Math.max(0, s.attributes.volume_level - 0.05);
      return Response.json([s]);
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;
  return { transport, calls, states };
}

describe('Home Assistant adapter', () => {
  it('validates the URL so tokens never travel unencrypted over the internet', () => {
    expect(validateHaUrl('http://homeassistant.local:8123/')).toBe('http://homeassistant.local:8123');
    expect(validateHaUrl('http://192.168.1.10:8123')).toBe('http://192.168.1.10:8123');
    expect(() => validateHaUrl('http://my-home.example.com')).toThrow(/https/);
    expect(validateHaUrl('https://my-home.example.com')).toBe('https://my-home.example.com');
    expect(() => validateHaUrl('http://user:pw@192.168.1.10')).toThrow();
  });
  it('maps entities to capabilities the entity actually supports', () => {
    const tv = mapEntity({ entity_id: 'media_player.tv', state: 'on', attributes: { device_class: 'tv', supported_features: 4 } })!;
    expect(tv.category).toBe('tv');
    expect(tv.actions.map((a) => a.name)).toEqual(['set_volume']); // no power/mute flags → not offered
    const onoff = mapEntity({ entity_id: 'light.x', state: 'on', attributes: { supported_color_modes: ['onoff'] } })!;
    expect(onoff.actions.some((a) => a.name === 'set_brightness')).toBe(false);
    expect(mapEntity({ entity_id: 'lock.d', state: 'locked', attributes: {} })!.actions.find((a) => a.name === 'unlock')!.risk).toBe('high');
    expect(mapEntity({ entity_id: 'sensor.p', state: '1.2', attributes: { device_class: 'power', unit_of_measurement: 'kW' } })!.state.powerW).toBe(1200);
    expect(mapEntity({ entity_id: 'light.y', state: 'unavailable', attributes: {} })!).toMatchObject({ available: false, evidence: 'unknown' });
    expect(mapEntity({ entity_id: 'automation.z', state: 'on', attributes: {} })).toBeUndefined();
  });
  it('reports a rejected token clearly', async () => {
    const { transport } = fakeHA();
    await expect(new HomeAssistantAdapter('http://127.0.0.1:8123', 'bad', transport).ping()).rejects.toThrow(/Token Home Assistant ditolak/);
  });
  it('end to end: Indonesian command → policy → HA service → state read back', async () => {
    const { transport, calls } = fakeHA();
    const ha = new HomeAssistantAdapter('http://127.0.0.1:8123', 'good', transport);
    expect(await ha.ping()).toBe('API running.');
    const registry = await ha.list();
    expect(registry.map((d) => d.id).sort()).toEqual(['ha:climate.ac_kamar', 'ha:light.kamar', 'ha:lock.depan', 'ha:media_player.tv', 'ha:sensor.daya_ac']);
    expect(registry.find((d) => d.id === 'ha:light.kamar')!.room).toBe('Kamar Tidur');
    const ex = new HomeExecutor(ha, new SafetyEngine(), Date.now, async () => {});
    const owner = { id: 'o', role: 'owner' as const, remote: false };
    const limits = { remoteEnabled: true, climate: { min: 18, max: 28 } };
    const intent = parseHomeCommand('atur AC kamar ke 24 derajat', registry);
    expect(intent?.kind).toBe('actions');
    const out = await ex.run(intent!.kind === 'actions' ? intent!.actions : [], registry, owner, limits, 'chat', async () => true);
    expect(out[0]).toMatchObject({ status: 'reported', state: { temperature: 24 } });
    expect(calls.find((c) => c.url === '/api/services/climate/set_temperature')!.body).toEqual({ entity_id: 'climate.ac_kamar', temperature: 24 });
    const light = await ex.run([{ deviceId: 'ha:light.kamar', action: 'set_brightness', params: { brightness: 40 } }], registry, owner, limits, 'chat', async () => true);
    expect(light[0]).toMatchObject({ status: 'reported', state: { brightness: 40, on: true } });
    // Unlock without the owner PIN (a plain click confirms, the PIN step does not) makes no HA call.
    const before = calls.length;
    const unlock = await ex.run([{ deviceId: 'ha:lock.depan', action: 'unlock' }], registry, owner, limits, 'chat', async (p) => !p.reauth);
    expect(unlock[0].status).toBe('rejected');
    expect(calls.slice(before).some((c) => c.url.includes('/services/lock/'))).toBe(false);
  });
});
