import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const Jimp = createRequire(import.meta.url)('jimp');

// Simuliert einen Rust-Server (DEMO_MODE=1), damit man die Oberfläche ohne Spielserver testen kann.
const SIZE = 3000, W = 1200, M = 100;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">
<rect width="${W}" height="${W}" fill="#1b4965"/><rect x="${M}" y="${M}" width="${W - 2 * M}" height="${W - 2 * M}" fill="#2a6f8f"/>
<path d="M250 350 Q400 150 700 220 T1000 520 Q1080 800 820 980 T420 1000 Q180 820 250 350Z" fill="#7a8b45"/>
<path d="M480 420 Q620 340 760 450 T820 700 Q700 820 540 760 T480 420Z" fill="#9aa35a"/>
<circle cx="640" cy="560" r="60" fill="#8a8f95"/><circle cx="380" cy="700" r="35" fill="#c9b37e"/></svg>`;
const MONUMENTS = [['airfield_display_name', 1500, 2200], ['launchsite', 900, 1500], ['military_tunnel_display_name', 2100, 1000], ['harbor_display_name', 2300, 2300], ['oil_rig_small', 2800, 600]];
const NAMES = ['Chris', 'Anna', 'Ben', 'Mika'];
const ent = { 1001: { type: 1, value: true }, 1002: { type: 1, value: false }, 1003: { type: 2, value: false }, 1004: { type: 3, items: [{ itemId: 1, quantity: 4000, itemIsBlueprint: false }, { itemId: 2, quantity: 900, itemIsBlueprint: false }], capacity: 48, hasProtection: true, protectionExpiry: Math.floor(Date.now() / 1000) + 3600 * 31 } };

export class FakeRustPlus extends EventEmitter {
  constructor() { super(); this.t0 = Date.now(); this.leader = '76561198000000001'; this.alive = true; this.customMap = undefined; }
  async demoMap() {
    if (this.customMap !== undefined) return this.customMap;
    try {
      const dir = process.env.DATA_DIR || path.resolve('data');
      const meta = JSON.parse(await readFile(path.join(dir, 'demo-map.json'), 'utf8'));
      const image = await readFile(path.join(dir, 'demo-map.jpg'));
      if (!Number.isFinite(meta.info?.mapSize) || meta.info.mapSize < 1000 || meta.info.mapSize > 10000 ||
          !Number.isFinite(meta.map?.width) || !Number.isFinite(meta.map?.height) || image.length > 20_000_000 ||
          !Array.isArray(meta.map?.monuments) || meta.map.monuments.length > 2000 ||
          meta.map.monuments.some((m) => typeof m.token !== 'string' || !Number.isFinite(m.x) || !Number.isFinite(m.y))) throw new Error('Invalid demo map data.');
      this.customMap = { info: meta.info, map: { ...meta.map, jpgImage: image } };
    } catch { this.customMap = null; }
    return this.customMap;
  }
  getCamera(id) { return (this.cam ||= new FakeCamera(id)); }
  connect() {
    setTimeout(() => this.emit('connected'), 300);
    this.chatT = setInterval(() => this.say('Anna', ['!time', '!team', '!devices'][Math.floor(Math.random() * 3)]), 60000);
  }
  disconnect() { clearInterval(this.chatT); }
  say(name, message) {
    const i = Math.max(0, NAMES.indexOf(name));
    this.emit('message', { broadcast: { teamMessage: { message: { steamId: `7656119800000000${i + 1}`, name, message, color: '#fff', time: Math.floor(Date.now() / 1000) } } } });
  }
  pos(i) {
    const a = (Date.now() - this.t0) / 40000 * (1 + i * 0.3) + i * 1.7;
    const center = this.customMap?.info.mapSize / 2 || 1500;
    return [center + Math.cos(a) * (500 + i * 120), center + Math.sin(a * 1.1) * (450 + i * 90)];
  }
  async sendRequestAsync(d) {
    await new Promise((r) => setTimeout(r, 20));
    if (d.getInfo) { const custom = await this.demoMap(); return { info: { name: 'DEMO • Rust Server', mapSize: custom?.info.mapSize || SIZE, wipeTime: custom?.info.wipeTime || Math.floor(this.t0 / 1000) - 86400 * 3, players: 187, maxPlayers: 200, queuedPlayers: 0, seed: custom?.info.seed || 1234, map: custom?.info.map || 'Procedural Map', url: '' } }; }
    if (d.getMap) { const custom = await this.demoMap(); return { map: custom?.map || { width: W, height: W, oceanMargin: M, jpgImage: Buffer.from(svg), monuments: MONUMENTS.map(([token, x, y]) => ({ token, x, y })) } }; }
    if (d.getTime) return { time: { dayLengthMinutes: 60, timeScale: 1, sunrise: 7, sunset: 19, time: ((Date.now() - this.t0) / 20000 + 9) % 24 } };
    if (d.getTeamInfo) {
      return { teamInfo: { leaderSteamId: this.leader, members: NAMES.map((name, i) => {
        const [x, y] = this.pos(i);
        return { steamId: `7656119800000000${i + 1}`, name, x, y, isOnline: i !== 3, isAlive: !(i === 2 && Math.floor(Date.now() / 30000) % 5 === 0), spawnTime: 0, deathTime: i === 2 ? Math.floor(Date.now() / 30000) : 0 };
      }) } };
    }
    if (d.getMapMarkers) {
      const a = (Date.now() - this.t0) / 90000; const cycle = Math.floor((Date.now() - this.t0) / 240000) % 2 === 0; const center = this.customMap?.info.mapSize / 2 || 1500;
      const monuments = this.customMap?.map.monuments || [];
      const outpost = monuments.find((m) => /^outpost$/i.test(m.token)) || { x: center + 20, y: center - 20 };
      const mining = monuments.find((m) => /mining_outpost/i.test(m.token)) || { x: center - 600, y: center + 200 };
      const rig = monuments.find((m) => /oil.*rig|rig.*oil/i.test(m.token));
      const markers = [{ id: 1, type: 5, x: center + Math.cos(a) * 1300, y: center + Math.sin(a) * 1300 }, { id: 2, type: 3, x: outpost.x, y: outpost.y, name: 'Outpost', sellOrders: [{ itemId: 1545779598, quantity: 1, currencyId: -932201673, costPerItem: 450, amountInStock: 3, itemIsBlueprint: false, currencyIsBlueprint: false }, { itemId: -151838493, quantity: 1000, currencyId: -932201673, costPerItem: 25, amountInStock: 12, itemIsBlueprint: false, currencyIsBlueprint: false }] },
        { id: 3, type: 3, x: mining.x, y: mining.y, name: 'Mining Outpost', sellOrders: [{ itemId: -151838493, quantity: 1000, currencyId: -932201673, costPerItem: 18, amountInStock: 5, itemIsBlueprint: false, currencyIsBlueprint: false }, { itemId: 69511070, quantity: 500, currencyId: -932201673, costPerItem: 40, amountInStock: 0, itemIsBlueprint: false, currencyIsBlueprint: false }], outOfStock: false }];
      if (cycle) markers.push({ id: 4, type: 8, x: center + Math.sin(a * 4) * 600, y: center + Math.cos(a * 3) * 600 }, { id: 5, type: 6, x: center + 915, y: center - 890 });
      if (rig) markers.push({ id: 6, type: 4, x: rig.x + 80, y: rig.y + 50 }, { id: 7, type: 6, x: rig.x, y: rig.y });
      return { mapMarkers: { markers } };
    }
    if (d.getEntityInfo) { const e = ent[d.entityId]; if (!e) throw { error: 'not_found' }; return { entityInfo: { type: e.type, payload: { ...e } } }; }
    if (d.setEntityValue) {
      const e = ent[d.entityId]; if (!e) throw { error: 'not_found' }; e.value = d.setEntityValue.value;
      setTimeout(() => this.emit('message', { broadcast: { entityChanged: { entityId: d.entityId, payload: { value: e.value } } } }), 100);
      return { success: {} };
    }
    if (d.getClanInfo) {
      const now = Math.floor(Date.now() / 1000);
      const ids = ['76561198000000001', '76561198000000002', '76561198000000003', '76561198000000004', '76561198000000005', '76561198000000006'];
      return { clanInfo: { clanInfo: { clanId: 4242, name: 'Demo Clan', created: now - 86400 * 40, creator: ids[0], motd: 'Heute Abend Raid auf den Nachbarn!', motdTimestamp: now - 3600, motdAuthor: ids[0],
        maxMemberCount: 50, roles: [{ roleId: 1, rank: 0, name: 'Leader' }, { roleId: 2, rank: 5, name: 'Mitglied' }],
        members: ids.map((id, i) => ({ steamId: id, roleId: i === 0 ? 1 : 2, joined: now - 86400 * (30 - i), lastSeen: now - (i === 3 ? 7200 : 0), online: i !== 3 })) } } };
    }
    if (d.getClanChat) return { clanChat: { messages: [{ steamId: '76561198000000005', name: 'Lena', message: 'Wer hat heute Abend Zeit?', time: Math.floor(Date.now() / 1000) - 600 }] } };
    if (d.sendClanMessage) { setTimeout(() => this.emit('message', { broadcast: { clanMessage: { clanId: 4242, message: { steamId: '76561198000000001', name: 'Chris', message: d.sendClanMessage.message, time: Math.floor(Date.now() / 1000) } } } }), 200); return { success: {} }; }
    if (d.sendTeamMessage) { setTimeout(() => this.say('Chris', d.sendTeamMessage.message), 200); return { success: {} }; }
    if (d.promoteToLeader) { this.leader = String(d.promoteToLeader.steamId); return { success: {} }; }
    return { success: {} };
  }
}
export const DEMO_DEVICES = [
  { entityId: 1001, name: 'Haupttor Licht', type: 'switch' }, { entityId: 1002, name: 'Auto-Turrets', type: 'switch' },
  { entityId: 1003, name: 'Raid-Alarm', type: 'alarm' }, { entityId: 1004, name: 'TC Upkeep', type: 'storage' },
];

// Simulierte Kamera: erzeugt kleine PNG-Frames mit bewegtem Objekt
class FakeCamera extends EventEmitter {
  constructor(id) { super(); this.id = id; this.t = 0; this.cameraSubscribeInfo = { width: 160, height: 90, controlFlags: 1 | 2 | 8 | 32 }; this.pan = 0; }
  isAutoTurret() { return true; }
  async subscribe() {
    this.on_ = setInterval(async () => {
      this.t++; const img = new Jimp(160, 90, 0x1a2a1aff);
      for (let y = 55; y < 90; y++) for (let x = 0; x < 160; x++) img.setPixelColor(0x3a4a2aff, x, y);
      const cx = Math.floor(80 + Math.sin(this.t / 6) * 50 + this.pan), cy = 60;
      for (let y = cy - 6; y < cy + 6; y++) for (let x = cx - 4; x < cx + 4; x++) if (x >= 0 && x < 160) img.setPixelColor(0xff5a30ff, x, y);
      this.emit('render', await img.getBufferAsync(Jimp.MIME_PNG));
    }, 300);
    this.emit('subscribed');
  }
  async unsubscribe() { clearInterval(this.on_); this.emit('unsubscribed'); }
  async move(buttons, x) { this.pan = Math.max(-60, Math.min(60, this.pan + (x || 0) * 5)); }
  async zoom() {} async shoot() {} async reload() {}
}

// Demo-Ersatz für BattleMetrics: der Test-Spieler wechselt regelmäßig den Status.
export function demoBattleMetrics() {
  let first = 0;
  const json = (body) => ({ ok: true, status: 200, json: async () => body });
  return async (url) => {
    const u = new URL(url);
    if (u.pathname === '/servers') return json({ data: [{ id: '42', type: 'server', attributes: { name: u.searchParams.get('filter[search]'), ip: '127.0.0.1' } }] });
    if (u.searchParams.get('filter[search]') !== '76561198999999999') return json({ data: [], included: [] });
    first ||= Date.now();
    return json({
      data: [{ id: '900', type: 'player', attributes: { name: 'Raider' }, relationships: { identifiers: { data: [{ type: 'identifier', id: 'i1' }] }, servers: { data: [{ type: 'server', id: '42', meta: { online: Math.floor((Date.now() - first) / 8000) % 2 === 0 } }] } } }],
      included: [{ type: 'identifier', id: 'i1', attributes: { type: 'steamID', identifier: '76561198999999999' } }],
    });
  };
}
