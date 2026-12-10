import { slug } from './util.js';
import { tr, TError } from '../public/i18n.js';

// Spieler-Tracking: Die Rust+-Schnittstelle zeigt nur Teammitglieder. Für beliebige Spieler fragen wir
// BattleMetrics (öffentliche Spieler- und Serverdaten) nach dem Online-Status auf dem aktuellen Server.
export const TRACK = { max: 5, intervalMs: 60000 };
const STEAM_ID = /^7656119\d{10}$/;
const API = 'https://api.battlemetrics.com';
const bad = (key, vars) => new TError(key, vars);
const clean = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);

export class Tracker {
  constructor({ app, rust, token = '', fetchFn = fetch, intervalMs = TRACK.intervalMs, steamNickname = null }) {
    this.app = app; this.rust = rust; this.token = token; this.fetchFn = fetchFn; this.intervalMs = intervalMs; this.steamNickname = steamNickname;
    app.data.tracked ||= [];
    this.bmServer = null; this.busy = false; this.timer = null;
  }

  get list() { return this.app.data.tracked; }

  // Getrackte Spieler gehören zu einem Server. Beim Wechsel wird die Liste geleert, sonst kämen falsche Offline-Meldungen.
  sync() {
    const id = this.rust.s.serverId;
    if (!id) return;
    if (this.list.length && this.app.data.trackedFor && this.app.data.trackedFor !== id) { this.app.data.tracked = []; this.app.save(); }
    if (this.app.data.trackedFor !== id) { this.app.data.trackedFor = id; this.app.save(); }
  }

  start() { this.timer ||= setInterval(() => this.tick().catch(() => {}), this.intervalMs); this.timer.unref?.(); }
  stop() { clearInterval(this.timer); this.timer = null; }

  async api(path, params) {
    const res = await this.fetchFn(`${API}${path}?${new URLSearchParams(params)}`, {
      headers: { Accept: 'application/json', ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) throw bad('BattleMetrics: zu viele Anfragen, bitte gleich nochmal versuchen');
    if (!res.ok) throw bad('BattleMetrics antwortet mit Fehler {n}', { n: res.status });
    return res.json();
  }

  // BattleMetrics-ID des aktuellen Rust-Servers (über Name und IP)
  async serverId() {
    const name = this.rust.s.info?.name, ip = this.rust.server?.ip;
    if (!name) throw bad('Der Servername ist noch nicht bekannt');
    const key = `${ip || ''}|${name}`;
    if (this.bmServer?.key === key) return this.bmServer.id;
    const j = await this.api('/servers', { 'filter[game]': 'rust', 'filter[search]': name, 'page[size]': '10' });
    const same = (j.data || []).filter((s) => String(s.attributes?.name || '').toLowerCase() === name.toLowerCase());
    const hit = (ip && same.find((s) => s.attributes?.ip === ip)) || same[0];
    if (!hit) throw bad('Dieser Server ist bei BattleMetrics nicht gelistet');
    this.bmServer = { key, id: String(hit.id) };
    return this.bmServer.id;
  }

  // -> { name, online } oder null, wenn BattleMetrics den Spieler nicht kennt
  async lookup(steamId) {
    const sid = await this.serverId();
    const j = await this.api('/players', { 'filter[search]': steamId, include: 'server,identifier', 'page[size]': '5' });
    const idents = new Map((j.included || []).filter((i) => i.type === 'identifier').map((i) => [String(i.id), i.attributes?.identifier]));
    const players = j.data || [];
    const hit = players.find((p) => (p.relationships?.identifiers?.data || []).some((r) => idents.get(String(r.id)) === steamId))
      || (players.length === 1 ? players[0] : null);
    if (!hit) return null;
    const rel = (hit.relationships?.servers?.data || []).find((s) => String(s.id) === sid);
    return { name: clean(hit.attributes?.name) || steamId, online: !!rel?.meta?.online };
  }

  async displayName(steamId, fallback) {
    if (this.steamNickname) {
      try { const name = clean(await this.steamNickname(steamId)); if (name) return name; } catch { /* Use the BattleMetrics name if the Steam profile is unavailable. */ }
    }
    return clean(fallback) || steamId;
  }

  async add(steamId, by) {
    this.sync();
    steamId = String(steamId || '').trim();
    if (!STEAM_ID.test(steamId)) throw bad('Bitte eine gültige Steam-ID angeben (17 Ziffern, beginnt mit 7656119)');
    const check = () => {
      if (this.list.some((t) => t.steamId === steamId)) throw bad('Dieser Spieler wird schon getrackt');
      if (this.list.length >= TRACK.max) throw bad('Es können höchstens {n} Spieler gleichzeitig getrackt werden', { n: TRACK.max });
    };
    check();
    const p = await this.lookup(steamId);
    if (!p) throw bad('Spieler bei BattleMetrics nicht gefunden');
    check(); // während der Abfrage kann sich die Liste geändert haben
    p.name = await this.displayName(steamId, p.name);
    check();
    this.list.push({ steamId, name: p.name, online: p.online, since: p.online ? Date.now() : null, by: String(by || '?'), addedAt: Date.now() });
    this.app.save();
    return p;
  }

  // Steam-ID oder (Teil-)Name
  remove(q) {
    this.sync();
    const s = slug(q); if (!s) throw bad('Steam-ID oder Name angeben');
    const t = this.list.find((x) => x.steamId === String(q).trim()) || this.list.find((x) => slug(x.name) === s) || this.list.find((x) => slug(x.name).includes(s));
    if (!t) throw bad('Dieser Spieler wird nicht getrackt');
    this.app.data.tracked = this.list.filter((x) => x !== t);
    this.app.save();
    return t;
  }

  summary() {
    this.sync();
    if (!this.list.length) return tr('Niemand wird getrackt. Nutzung: {p}track <Steam-ID>', { p: this.prefix() });
    return tr('Getrackt: {list}', { list: this.list.map((t) => `${t.name} (${t.online ? tr('online') : tr('offline')})`).join(', ') });
  }
  prefix() { return this.rust.settings?.data?.prefix || '!'; }

  // Fragt alle getrackten Spieler ab und meldet Wechsel. Bei Netzwerkfehlern bleibt der alte Zustand erhalten.
  async tick() {
    this.sync();
    if (this.busy || !this.rust.connected || !this.list.length) return;
    this.busy = true;
    try {
      for (const t of [...this.list]) {
        let p; try { p = await this.lookup(t.steamId); } catch { continue; }
        if (!p || !this.list.includes(t)) continue;
        t.name = await this.displayName(t.steamId, p.name);
        if (p.online && !t.online) { t.online = true; t.since = Date.now(); this.rust.event('track', tr('{name} went online', { name: t.name })); }
        else if (!p.online && t.online) {
          t.online = false; t.since = null; this.rust.event('track', tr('{name} went offline', { name: t.name }));
        }
      }
      this.app.save();
    } finally { this.busy = false; }
  }
}
