import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import RustPlus from '@liamcottle/rustplus.js';
import {CompanionClient,COMPANION_ID} from './companion-client.js';
import { FakeRustPlus } from './demo.js';
import { gridOf, splitChat, fmtClock, fmtDur } from './util.js';
import { gameClockState } from '../public/game-clock.js';
import { mapOceanColor } from '../public/map-viewport.js';
import { tr, TError } from '../public/i18n.js';
import { itemName } from './items.js';
import { updateCargoDock, updateOilRigTimers } from './cargo-tracker.js';

const MT = { 1: 'player', 2: 'explosion', 3: 'shop', 4: 'ch47', 5: 'cargo', 6: 'crate', 7: 'radius', 8: 'heli' };
const ETYPE = { 1: 'switch', 2: 'alarm', 3: 'storage' };
const EVENT_TEXT = {
  cargo: ['Cargo Ship ist erschienen', 'Cargo Ship hat die Karte verlassen'],
  heli: ['Patrol Heli ist erschienen', 'Patrol Heli ist weg'],
  ch47: ['Chinook (CH47) ist erschienen', 'Chinook (CH47) ist weg'],
}; // deutsche Schlüssel, übersetzt wird beim Auslösen

export class RustManager extends EventEmitter {
  constructor({ app, settings, heat, demo, getAccountToken = () => null }) {
    super();
    this.app = app; this.settings = settings; this.heat = heat; this.demo = demo;
    this.getAccountToken=getAccountToken;
    this.s = { status: 'idle', error: null, serverId: null, info: null, map: null, mapImg: null, mapMime: 'image/jpeg', mapVersion: 0,
      time: null, timeUpdatedAt: 0, team: { leader: null, members: [] }, markers: [], shops: [], cargoDock: { active: null, candidate: null, byHarbor: {} }, oilRigTimers: { timers: {}, seen: {} }, chat: [], events: [], clan: null, clanChat: [] };
    this.client = null; this.seeded = false; this.prevIds = {}; this.prevMembers = new Map();
    this.nextSlot = 0; this.chatQ = []; this.sent = new Map(); this.retry = 0; this.alarmSeen = new Map();
    this.shopSig = ''; this.cams = new Map(); this.cam = null;
    this.switchRequests = new Map();
    this.dayPrev = null;
    this.known = new Map(); // steamId -> Name (aus Team und Clan-Chat)
  }

  get servers() { return this.app.data.servers; }
  get server() { return this.servers.find((x) => x.id === this.s.serverId); }
  get devices() { return this.server?.devices || []; }
  get mapSize() { return this.s.info?.mapSize || 0; }
  get connected() { return this.s.status === 'connected'; }
  grid(x, y) { return gridOf(x, y, this.mapSize); }

  // ---------- Server verwalten ----------
  upsertServer(d) {
    if (!d.ip || d.port==null || d.playerId==null || d.playerToken==null || String(d.port)==='undefined') throw new Error('Incomplete server pairing. Pair the server again in game.');
    if (d.companionId && !COMPANION_ID.test(d.companionId)) throw new Error('Invalid companion server ID.');
    let sv = this.servers.find((x) => x.ip === d.ip && String(x.port) === String(d.port) && String(x.playerId) === String(d.playerId));
    if(!sv&&d.companionId&&d.accountId)sv=this.servers.find(x=>x.accountId===d.accountId&&String(x.playerId)===String(d.playerId)&&x.name===d.name&&(!x.ip||x.port==='undefined'));
    if (!sv) {
      sv = { id: crypto.randomUUID().slice(0, 8), devices: [], cameras: [] };
      this.servers.push(sv);
    }
    Object.assign(sv, { name: d.name || sv.name || d.ip, accountId: d.accountId || sv.accountId, accountLabel: d.accountLabel || sv.accountLabel, ip: d.ip, port: String(d.port), playerId: String(d.playerId), playerToken: String(d.playerToken) });
    if(d.companionId)sv.companionId=d.companionId;
    this.app.save();
    return sv;
  }

  removeServer(id) {
    const server = this.servers.find((x) => x.id === id);
    if (this.demo && server?.ip === 'demo') throw new Error('The demo Rust server cannot be removed while demo mode is enabled.');
    if (this.s.serverId === id) this.disconnect();
    this.app.data.servers = this.servers.filter((x) => x.id !== id);
    this.app.save();
  }

  upsertDevice(sv, d) {
    let dev = sv.devices.find((x) => x.entityId === Number(d.entityId));
    if (!dev) {
      dev = { entityId: Number(d.entityId), name: d.name || `Gerät ${d.entityId}`, type: ETYPE[Number(d.type)] || d.type || 'switch',
        group: '', cmd: '', chat: true, x: null, y: null, value: null, items: 0, upkeepUntil: null, online: true };
      sv.devices.push(dev);
    } else if (d.name) dev.name = d.name;
    this.app.save();
    return dev;
  }

  // ---------- Verbindung ----------
  async connect(serverId) {
    this.disconnect(true);
    const sv = this.servers.find((x) => x.id === serverId);
    if (!sv) throw new TError('Server unbekannt');
    this.s.serverId = serverId; this.s.status = 'connecting'; this.s.error = null;
    this.app.data.activeServer = serverId; this.app.save();
    this.emit('status');
    let c;
    try { c = this.demo ? new FakeRustPlus() : sv.companionId ? new CompanionClient(sv.companionId,this.getAccountToken(sv.accountId),sv.playerId,sv.playerToken) : new RustPlus(sv.ip, sv.port, sv.playerId, sv.playerToken); }
    catch(error){this.s.status='idle';this.s.error=error.message;this.emit('status');throw error;}
    this.client = c;
    c.on('error', (e) => { if(this.client===c)this.fail(e); });
    c.on('connected', () => { clearTimeout(this.connectT); if (this.client === c) this.onConnected().catch((e) => { if (this.client === c) this.fail(e); }); });
    c.on('disconnected', () => { if (this.client === c) this.fail(new Error('Verbindung getrennt')); });
    c.on('message', (m) => this.onMessage(m));
    this.connectT=setTimeout(()=>{if(this.client===c)this.fail(new Error('Rust server connection timed out.'));},20000);
    c.connect();
  }

  disconnect(keepId = false) {
    clearTimeout(this.connectT); clearTimeout(this.pollT); clearTimeout(this.retryT); this.cam = null; this.cams = new Map();
    const c = this.client; this.client = null;
    try { c?.removeAllListeners?.(); c?.on?.('error', () => {}); c?.disconnect(); } catch { /* egal */ }
    this.s.status = 'idle'; this.s.time = null; this.s.timeUpdatedAt = 0;
    this.s.info = null; this.s.map = null; this.s.mapImg = null; this.s.cargoDock = { active: null, candidate: null, byHarbor: {} }; this.s.oilRigTimers = { timers: {}, seen: {} }; this.s.mapVersion++;
    this.s.team = { leader: null, members: [] }; this.s.markers = []; this.s.shops = [];
    if (!keepId) { this.s.serverId = null; this.app.data.activeServer = null; this.app.save(); }
    this.emit('status');
  }

  fail(e) {
    if (!this.client) return;
    clearTimeout(this.connectT); clearTimeout(this.pollT); this.cam = null; this.cams = new Map();
    const id = this.s.serverId;
    try { this.client.removeAllListeners(); this.client.on('error', () => {}); this.client.disconnect(); } catch { /* egal */ }
    this.client = null;
    this.s.status = 'reconnecting'; this.s.error = e?.message || String(e);
    this.emit('status');
    const wait = Math.min(60000, 3000 * 2 ** this.retry++);
    this.retryT = setTimeout(() => this.connect(id).catch((x) => this.fail(x)), wait);
  }

  async limit() { const now = Date.now(); this.nextSlot = Math.max(now, this.nextSlot) + 350; await new Promise((r) => setTimeout(r, this.nextSlot - 350 - now)); }

  async req(data, timeout = 8000) {
    const client = this.client;
    if (!client) throw new TError('nicht verbunden');
    await this.limit();
    if (this.client !== client) throw new Error('Rust connection changed before the request was sent.');
    try {
      const response = await client.sendRequestAsync(data, timeout);
      if (this.client !== client) throw new Error('Rust connection changed while waiting for a response.');
      return response;
    } catch (e) { throw new Error(e?.error || e?.message || String(e)); }
  }

  async onConnected() {
    const client = this.client;
    this.retry = 0; this.seeded = false; this.prevIds = {}; this.prevMembers = new Map(); this.dayPrev = null;
    const info = (await this.req({ getInfo: {} })).info;
    this.s.info = { name: info.name, mapSize: info.mapSize, wipeTime: info.wipeTime, players: info.players, maxPlayers: info.maxPlayers, queued: info.queuedPlayers, seed: info.seed, map: info.map, url: info.url };
    const sv = this.server; if (sv && info.name) sv.name = info.name;
    const map = (await this.req({ getMap: {} }, 30000)).map;
    const img = Buffer.from(map.jpgImage);
    this.s.mapImg = img; this.s.mapMime = img.slice(0, 5).toString() === '<svg ' || img.slice(0, 4).toString() === '<svg' ? 'image/svg+xml' : 'image/jpeg';
    this.s.map = { width: map.width, height: map.height, oceanMargin: map.oceanMargin, background: mapOceanColor(map.background), monuments: map.monuments.map((m) => ({ token: m.token, x: m.x, y: m.y })) };
    this.s.mapVersion++;
    this.heat.attach(`${sv.ip}_${sv.port}`, info.mapSize, info.wipeTime);
    if (this.app.data.wipes[sv.id] !== info.wipeTime) { // neuer Wipe -> Todesliste & Notizen leeren
      this.app.data.wipes[sv.id] = info.wipeTime; this.app.data.deaths = []; this.app.data.notes = [];
    }
    this.s.status = 'connected'; this.s.error = null;
    await this.pollTime();
    if (this.client !== client) return;
    await this.refreshDevices();
    if (this.client !== client) return;
    await this.loadClan();
    if (this.client !== client) return;
    this.emit('status');
    this.emit('snapshot');
    this.poll();
  }

  async pollTime() {
    try {
      const value = (await this.req({ getTime: {} }))?.time;
      if (value && Number.isFinite(Number(value.time)) && Number.isFinite(Number(value.sunrise)) && Number.isFinite(Number(value.sunset))) {
        this.s.time = { time: Number(value.time), sunrise: Number(value.sunrise), sunset: Number(value.sunset), dayLengthMinutes: Number(value.dayLengthMinutes) };
        this.s.timeUpdatedAt = Date.now();
        this.checkDayNight();
      }
      await this.refreshServerInfo();
    } catch { /* nicht kritisch */ }
  }

  async refreshServerInfo() {
    const client = this.client, sv = this.server;
    if (!client || !sv || !this.s.info || this.s.status !== 'connected') return false;
    const info = (await this.req({ getInfo: {} }))?.info;
    if (!info || this.client !== client) return false;
    const previous = this.s.info;
    const mapChanged = Number(previous.mapSize) !== Number(info.mapSize) ||
      String(previous.seed) !== String(info.seed) || previous.map !== info.map ||
      Number(previous.wipeTime) !== Number(info.wipeTime);
    let nextMap = null;
    if (mapChanged) {
      nextMap = (await this.req({ getMap: {} }, 30000))?.map;
      if (!nextMap || this.client !== client) return false;
    }
    Object.assign(previous, {
      name: info.name, mapSize: info.mapSize, wipeTime: info.wipeTime,
      players: info.players, maxPlayers: info.maxPlayers, queued: info.queuedPlayers,
      seed: info.seed, map: info.map, url: info.url,
    });
    if (info.name && sv.name !== info.name) { sv.name = info.name; this.app.save(); }
    if (mapChanged) {
      const img = Buffer.from(nextMap.jpgImage);
      this.s.mapImg = img;
      this.s.mapMime = img.slice(0, 5).toString() === '<svg ' || img.slice(0, 4).toString() === '<svg' ? 'image/svg+xml' : 'image/jpeg';
      this.s.map = { width: nextMap.width, height: nextMap.height, oceanMargin: nextMap.oceanMargin, background: mapOceanColor(nextMap.background), monuments: (nextMap.monuments || []).map((m) => ({ token: m.token, x: m.x, y: m.y })) };
      this.s.mapVersion++;
      this.heat.attach(`${sv.ip}_${sv.port}`, info.mapSize, info.wipeTime);
      this.prevIds = {}; this.seeded = false;
      this.s.markers = []; this.s.shops = []; this.s.shopsFull = [];
      this.s.cargoDock = { active: null, candidate: null, byHarbor: {} };
      this.s.oilRigTimers = { timers: {}, seen: {} };
      if (this.app.data.wipes[sv.id] !== info.wipeTime) {
        this.app.data.wipes[sv.id] = info.wipeTime;
        this.app.data.deaths = []; this.app.data.notes = [];
        this.app.save();
      }
      this.emit('status'); this.emit('snapshot');
    }
    return true;
  }

  async refreshDevices() { for (const d of this.devices) await this.refreshDevice(d).catch(() => {}); }

  async refreshDevice(d) {
    try {
      const r = (await this.req({ entityId: d.entityId, getEntityInfo: {} })).entityInfo;
      d.type = ETYPE[r.type] || d.type; d.online = true; d.error = null; this.applyPayload(d, r.payload);
    } catch (e) { d.online = false; d.error = e.message; }
    this.emit('device', d);
    return d;
  }

  applyPayload(d, p = {}) {
    if (d.type === 'storage') {
      d.items = (p.items || []).reduce((a, i) => a + i.quantity, 0);
      d.stacks = (p.items || []).length; d.capacity = p.capacity;
      d.upkeepUntil = p.hasProtection && p.protectionExpiry ? p.protectionExpiry * 1000 : null;
    } else d.value = !!p.value;
  }

  async poll() {
    clearTimeout(this.pollT);
    if (!this.client || this.s.status !== 'connected') return;
    try {
      const t = (await this.req({ getTeamInfo: {} })).teamInfo;
      const m = (await this.req({ getMapMarkers: {} })).mapMarkers;
      this.applyTeam(t); this.applyMarkers(m.markers || []);
      this.seeded = true;
      const pc = this.pollCount = (this.pollCount || 0) + 1;
      if (pc % 10 === 0) this.pollTime();
      if (pc % 100 === 0) this.loadClan();
      this.emit('tick');
    } catch (e) {
      if (!this.client) return;
      this.s.error = e.message;
      if (/timeout|not connected|nicht verbunden/i.test(e.message) && (this.failures = (this.failures || 0) + 1) >= 3) { this.failures = 0; return this.fail(e); }
    }
    this.pollT = setTimeout(() => this.poll(), this.settings.data.pollIntervalMs);
  }

  // ---------- Team ----------
  applyTeam(t) {
    const now = Date.now(); const afkMs = this.settings.data.afkMinutes * 60000; let newName = false;
    const members = (t.members || []).map((m) => {
      const id = String(m.steamId); const prev = this.prevMembers.get(id);
      const moved = !prev || Math.hypot(m.x - prev.x, m.y - prev.y) > 4;
      const lastMove = moved || !prev.isOnline ? now : prev.lastMove;
      if (this.known.get(id) !== m.name) { this.known.set(id, m.name); newName = true; }
      const cur = { steamId: id, name: m.name, x: m.x, y: m.y, isOnline: m.isOnline, isAlive: m.isAlive, deathTime: m.deathTime, spawnTime: m.spawnTime, lastMove };
      cur.positionAt = now;
      if (cur.isOnline && cur.isAlive && prev?.isOnline && prev.isAlive &&
          cur.spawnTime === prev.spawnTime && cur.deathTime === prev.deathTime) {
        const dx = cur.x - prev.x, dy = cur.y - prev.y;
        const distance = Math.hypot(dx, dy);
        const elapsed = (now - prev.positionAt) / 1000;
        // Ignore position jitter and jumps that are implausible even in a vehicle.
        if (elapsed > 0 && elapsed < 15 && distance >= 2 && distance <= 75 * elapsed) {
          cur.travelHeading = Math.atan2(dx, dy) * 180 / Math.PI;
        }
      }
      cur.afk = cur.isOnline && cur.isAlive && now - lastMove > afkMs;
      cur.grid = this.grid(m.x, m.y);
      if (this.seeded && prev) {
        if (prev.isOnline !== cur.isOnline) this.event('online', tr(cur.isOnline ? '{name} ist online' : '{name} ist offline', { name: cur.name }), cur);
        if ((prev.isAlive && !cur.isAlive) || (!cur.isAlive && prev.deathTime !== cur.deathTime)) {
          this.app.data.deaths.unshift({ ts: now, steamId: id, name: cur.name, x: cur.x, y: cur.y, grid: cur.grid });
          this.app.data.deaths.length = Math.min(this.app.data.deaths.length, 200); this.app.save();
          this.heat.record('deaths', id, cur.x, cur.y);
          this.event('death', tr('{name} ist gestorben ({grid})', { name: cur.name, grid: cur.grid }), cur);
        }
      }
      if (cur.isOnline && cur.isAlive) this.heat.record('players', id, cur.x, cur.y, this.settings.data.heatmapSampleSeconds * 1000);
      this.prevMembers.set(id, cur);
      return cur;
    });
    this.s.team = { leader: String(t.leaderSteamId), members };
    if (newName && this.s.clan) this.emit('clan'); // Clan-Liste zeigt die neuen Namen
  }

  // ---------- Tag/Nacht ----------
  checkDayNight() {
    const t = this.s.time;
    if (!t || ![t.time, t.sunrise, t.sunset].every(Number.isFinite) || t.sunrise < 0 || t.sunrise >= 24 || t.sunset < 0 || t.sunset >= 24 || t.sunrise === t.sunset) return;
    const now = Date.now(), clock = gameClockState(t, now, now), day = clock.isDay;
    if (this.dayPrev !== null && this.dayPrev !== day) {
      const text = day ? tr('Es wird Tag (Sonnenuntergang {t})', { t: fmtClock(t.sunset) })
        : Number.isFinite(clock.untilSunriseSeconds) ? tr('Es wird Nacht – Tag in etwa {duration} (Sonnenaufgang {t})', { duration: fmtDur(clock.untilSunriseSeconds * 1000), t: fmtClock(t.sunrise) })
        : tr('Es wird Nacht (Sonnenaufgang {t})', { t: fmtClock(t.sunrise) });
      this.event('daynight', text, { phase: day ? 'day' : 'night' });
    }
    this.dayPrev = day;
  }

  // ---------- Clan ----------
  // Zeitstempel können Sekunden oder Millisekunden sein
  ts(v) { const n = Number(String(v ?? 0)); return n > 0 ? (n > 1e12 ? n : n * 1000) : null; }

  clanMsg(m) { return { steamId: String(m.steamId), name: String(m.name || ''), message: String(m.message || ''), time: this.ts(m.time) || Date.now() }; }

  async loadClan() {
    try {
      const r = await this.req({ getClanInfo: {} });
      this.applyClan(r.clanInfo?.clanInfo || null);
      if (this.s.clan) {
        const c = await this.req({ getClanChat: {} });
        this.s.clanChat = (c.clanChat?.messages || []).slice(-50).map((m) => this.clanMsg(m));
        for (const m of this.s.clanChat) this.known.set(m.steamId, m.name);
      } else this.s.clanChat = [];
    } catch { this.s.clan = null; this.s.clanChat = []; } // kein Clan oder Funktion nicht verfügbar
    this.emit('clan');
  }

  applyClan(info) {
    if (!info) { this.s.clan = null; return; }
    const roles = new Map((info.roles || []).map((r) => [r.roleId, r]));
    const members = (info.members || []).map((m) => {
      const role = roles.get(m.roleId);
      return { steamId: String(m.steamId), role: role?.name || '', rank: role?.rank ?? 99, joined: this.ts(m.joined), lastSeen: this.ts(m.lastSeen), online: !!m.online };
    }).sort((a, b) => a.rank - b.rank || Number(b.online) - Number(a.online));
    this.s.clan = {
      id: String(info.clanId), name: info.name, created: this.ts(info.created), creator: String(info.creator),
      motd: info.motd || '', motdAuthor: info.motdAuthor ? String(info.motdAuthor) : null, motdTime: this.ts(info.motdTimestamp),
      max: info.maxMemberCount || 0, members,
    };
  }

  nameOf(id) { return this.known.get(String(id)) || null; }

  // Clan inkl. aufgelöster Namen für Webseite und Commands
  clanView() {
    const c = this.s.clan; if (!c) return null;
    return { ...c, creatorName: this.nameOf(c.creator), motdAuthorName: c.motdAuthor ? this.nameOf(c.motdAuthor) : null,
      members: c.members.map((m) => ({ ...m, name: this.nameOf(m.steamId) })) };
  }

  async sendClanChat(text) {
    if (!this.s.clan) throw new TError('Das Bot-Konto ist in keinem Clan');
    const message = String(text).replace(/[<>]/g, '').slice(0, 128);
    this.sent.set(message.replace(/\s+/g, ' ').trim(), Date.now());
    await this.req({ sendClanMessage: { message } });
  }

  // ---------- Marker & Events ----------
  applyMarkers(raw) {
    const dyn = []; const shops = []; const cur = {};
    for (const m of raw) {
      const type = MT[m.type] || 'other';
      if (type === 'shop') {
        const orders = (m.sellOrders || []).map((o) => ({ item: o.itemId, qty: o.quantity, cur: o.currencyId, cost: o.costPerItem, stock: o.amountInStock, bp: !!o.itemIsBlueprint, curBp: !!o.currencyIsBlueprint }));
        const desc = orders.slice(0, 4).map((o) => `${o.qty}× ${itemName(o.item, o.bp)} ← ${o.cost}× ${itemName(o.cur, o.curBp)}${o.stock ? '' : ' (leer)'}`).join('\n');
        shops.push({ id: m.id, x: m.x, y: m.y, name: m.name || 'Shop', out: !!m.outOfStock, orders: orders.length, desc, grid: this.grid(m.x, m.y), list: orders }); continue;
      }
      if (type === 'player') { const player = this.s.team.members.find(p => p.steamId === String(m.steamId)); if (player && Object.prototype.hasOwnProperty.call(m, 'rotation') && Number.isFinite(m.rotation)) { player.heading = m.rotation; player.headingAt = Date.now(); } continue; } // Teamspieler kommen aus teamInfo
      const o = { id: m.id, type, x: m.x, y: m.y, rot: m.rotation || 0, radius: m.radius || 0, grid: this.grid(m.x, m.y) };
      dyn.push(o); (cur[type] ||= new Set()).add(m.id);
      if (type !== 'radius') this.heat.record(type, 'all', m.x, m.y, this.settings.data.heatmapSampleSeconds * 1000 / 2 + 1);
      if (this.seeded && !this.prevIds[type]?.has(m.id)) {
        if (EVENT_TEXT[type]) this.event(type, `${tr(EVENT_TEXT[type][0])} (${o.grid})`, o);
        else if (type === 'crate') this.event('crate', tr('Gesperrte Kiste bei {grid}', { grid: o.grid }), o);
        else if (type === 'explosion') this.event('explosion', tr('Explosion bei {grid}', { grid: o.grid }), o);
      }
    }
    if (this.seeded) for (const k of Object.keys(EVENT_TEXT)) if ((this.prevIds[k]?.size || 0) > 0 && !(cur[k]?.size)) this.event(k, tr(EVENT_TEXT[k][1]));
    this.prevIds = cur; this.s.markers = dyn;
    this.s.cargoDock = updateCargoDock(dyn, this.s.map, this.s.cargoDock);
    this.s.oilRigTimers = updateOilRigTimers(dyn, this.s.map, this.s.oilRigTimers);
    const sig = shops.map((x) => x.id + ':' + x.list.map((o) => o.stock).join('.')).join(',');
    this.s.shopsChanged = sig !== this.shopSig; this.shopSig = sig; this.s.shopsFull = shops;
    this.s.shops = shops.map(({ list, ...slim }) => slim); // Karte braucht nur die Kurzform
  }

  event(kind, text, pos) {
    const e = { ts: Date.now(), kind, text, x: pos?.x ?? null, y: pos?.y ?? null, ...(pos?.phase ? { phase: pos.phase } : {}) };
    this.s.events.unshift(e); this.s.events.length = Math.min(this.s.events.length, 100);
    this.emit('event', e);
  }

  // ---------- Broadcasts ----------
  onMessage(msg) {
    const b = msg.broadcast; if (!b) return;
    if (b.teamMessage) {
      const t = b.teamMessage.message;
      const m = { steamId: String(t.steamId), name: t.name, message: t.message, time: Number(t.time) * 1000 || Date.now() };
      this.s.chat.push(m); if (this.s.chat.length > 100) this.s.chat.shift();
      this.emit('chat', m);
    }
    if (b.teamChanged?.teamInfo) { this.applyTeam(b.teamChanged.teamInfo); this.emit('tick'); }
    if (b.clanChanged) { this.applyClan(b.clanChanged.clanInfo || null); this.emit('clan'); }
    if (b.clanMessage?.message) {
      const m = this.clanMsg(b.clanMessage.message);
      this.s.clanChat.push(m); if (this.s.clanChat.length > 100) this.s.clanChat.shift();
      this.known.set(m.steamId, m.name);
      this.emit('clanchat', m);
    }
    if (b.entityChanged) {
      const d = this.devices.find((x) => x.entityId === b.entityChanged.entityId);
      if (!d) return;
      const was = d.value; this.applyPayload(d, b.entityChanged.payload); d.online = true;
      this.emit('device', d);
      if (d.type === 'alarm' && d.value && !was) this.alarm(d.name, tr('Alarm „{name}“ wurde ausgelöst!', { name: d.name }), d.entityId);
    }
  }

  alarm(name, text, key) {
    const k = key ?? name; const now = Date.now();
    if (now - (this.alarmSeen.get(k) || 0) < 20000) return;
    this.alarmSeen.set(k, now);
    this.event('alarm', text);
  }

  // ---------- Kameras (CCTV / PTZ / Auto-Turrets) ----------
  // Der Rust-Server erlaubt nur ein aktives Kamera-Abo pro Verbindung.
  async openCamera(id, owner) {
    if (!this.connected) throw new TError('Nicht mit dem Rust-Server verbunden');
    clearTimeout(this.camTimer);
    if (this.cam && this.cam.id !== id) {
      if (this.cam.owners.size) throw new TError('Kamera „{id}“ wird gerade angesehen – es ist nur eine Kamera gleichzeitig möglich', { id: this.cam.id });
      await this.closeCamera();
    }
    if (!this.cam) {
      let camera = this.cams.get(id);
      if (!camera) { camera = this.client.getCamera(id); camera.on('render', (png) => { if (this.cam?.id === id) this.emit('camframe', id, png); }); this.cams.set(id, camera); }
      this.cam = { id, camera, owners: new Set(), info: null };
      try { await camera.subscribe(); } catch (e) { this.cam = null; throw new TError('Kamera „{id}“ nicht erreichbar: {err}', { id, err: e?.error || e?.message || e }); }
      const i = camera.cameraSubscribeInfo || {};
      this.cam.info = { width: i.width, height: i.height, flags: i.controlFlags | 0, turret: !!camera.isAutoTurret?.() };
    }
    this.cam.owners.add(owner);
    return this.cam.info;
  }
  releaseCamera(owner) {
    if (!this.cam) return;
    this.cam.owners.delete(owner);
    if (!this.cam.owners.size) { clearTimeout(this.camTimer); this.camTimer = setTimeout(() => this.closeCamera(), 5000); }
  }
  async closeCamera() {
    const c = this.cam; this.cam = null; clearTimeout(this.camTimer);
    try { await c?.camera.unsubscribe(); } catch { /* egal */ }
  }
  async cameraInput(buttons, x, y) {
    if (!this.cam) throw new TError('Keine Kamera aktiv');
    await this.cam.camera.move(Number(buttons) | 0, Number(x) || 0, Number(y) || 0);
  }
  async cameraAction(kind) {
    if (!this.cam) throw new TError('Keine Kamera aktiv');
    const c = this.cam.camera;
    if (kind === 'zoom') await c.zoom(); else if (kind === 'shoot') { if (!c.isAutoTurret()) throw new TError('Keine Auto-Turret-Kamera'); await c.shoot(); } else if (kind === 'reload') await c.reload();
  }

  // ---------- Steuerung ----------
  isSwitchPending(entityId) { return this.switchRequests.has(`${this.s.serverId}:${Number(entityId)}`); }
  async setSwitch(entityId, value) {
    const d = this.devices.find((x) => x.entityId === Number(entityId));
    if (!d || d.type !== 'switch') throw new TError('Kein Smart Switch');
    if (typeof value !== 'boolean') throw new Error('Switch value must be true or false.');
    if (!this.connected) throw new Error('Connect to the Rust server before controlling a switch.');
    const serverId=this.s.serverId,key=`${serverId}:${d.entityId}`,pending=this.switchRequests.get(key);
    if(pending){if(pending.value===value)return pending.promise;throw new Error('A switch command is already pending. Wait for its result.');}
    const entry={value};this.switchRequests.set(key,entry);
    entry.promise=(async()=>{
      try {
        await this.req({entityId:d.entityId,setEntityValue:{value}});
        if(this.s.serverId!==serverId)throw new Error('The active server changed.');
        d.error=null;d.value=value;d.online=true;return d;
      } catch(e){d.error=e.message;throw new TError('{name}: {err} – Konto im Spiel für dieses Gerät autorisiert?',{name:d.name,err:e.message});}
      finally{this.switchRequests.delete(key);if(this.s.serverId===serverId&&this.devices.includes(d))this.emit('device',d);}
    })();
    this.emit('device',d);
    return entry.promise;
  }

  async promote(steamId) { await this.req({ promoteToLeader: { steamId: String(steamId) } }); }

  sendChat(text) {
    for (const c of splitChat(text)) if (this.chatQ.length < 40) this.chatQ.push(c); // Schutz vor Überflutung
    if (this.chatT) return;
    const step = () => {
      const c = this.chatQ.shift();
      if (!c) { this.chatT = null; return; }
      this.sent.set(c, Date.now());
      this.req({ sendTeamMessage: { message: c } }).catch(() => {});
      this.chatT = setTimeout(step, 1200);
    };
    step();
  }

  // Shop-Suche: mode 'sell' = Automaten, die das Item verkaufen; 'buy' = Automaten, die das Item annehmen
  searchShops(ids, mode = 'sell', limit = 60) {
    const out = [];
    for (const sh of this.s.shopsFull || []) for (const o of sh.list) {
      const hit = !ids.size || (mode === 'sell' ? ids.has(o.item) : ids.has(o.cur));
      if (!hit || (mode === 'sell' && !o.stock)) continue;
      out.push({ shop: sh.name, x: sh.x, y: sh.y, grid: sh.grid, item: o.item, itemName: itemName(o.item, o.bp), qty: o.qty, cur: o.cur, curName: itemName(o.cur, o.curBp), cost: o.cost, stock: o.stock, unit: o.cost / o.qty });
    }
    out.sort(mode === 'sell' ? (a, b) => a.curName.localeCompare(b.curName) || a.unit - b.unit : (a, b) => b.qty / b.cost - a.qty / a.cost);
    return out.slice(0, limit);
  }

  isOwnEcho(text) {
    const t = this.sent.get(String(text).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim());
    for (const [k, v] of this.sent) if (Date.now() - v > 60000) this.sent.delete(k);
    return t && Date.now() - t < 60000;
  }
}
