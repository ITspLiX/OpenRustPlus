import { measureRoute } from '../public/map-measurement.js';
import { fmtClock, fmtDur, slug, splitChat } from './util.js';
import { parsePollArgs } from './polls.js';
import { tr, TError } from '../public/i18n.js';
import {teamStatsChat} from './team-stats.js';
import {gameClockState} from '../public/game-clock.js';

export function formatGameTime(rust, settings, now = Date.now()) {
  const t = rust.s.time, maxAge = Math.max(60_000, (Number(settings.data.pollIntervalMs) || 3000) * 15);
  if (!rust.connected || !t || ![t.time,t.sunrise,t.sunset].every(Number.isFinite) || t.time < 0 || t.time > 24 || t.sunrise < 0 || t.sunrise >= 24 || t.sunset < 0 || t.sunset >= 24 || t.sunrise === t.sunset || !rust.s.timeUpdatedAt || now - rust.s.timeUpdatedAt > maxAge) return tr('Ingame-Zeit gerade nicht verfügbar (Serverstatus fehlt oder ist veraltet)');
  const clock = gameClockState(t, rust.s.timeUpdatedAt, now);
  if (!clock || clock.stale) return tr('Ingame-Zeit gerade nicht verfügbar (Serverstatus fehlt oder ist veraltet)');
  const base = clock.isDay ? tr('Ingame {t} – Tag, Sonnenuntergang {s}', { t: clock.hm, s: fmtClock(t.sunset) }) : tr('Ingame {t} – Nacht, Sonnenaufgang {s}', { t: clock.hm, s: fmtClock(t.sunrise) });
  if (!clock.isDay) {
    return base + (Number.isFinite(clock.untilSunriseSeconds)
      ? tr(' – Tageslicht in etwa {m} Min', { m: Math.ceil(clock.untilSunriseSeconds / 60) })
      : tr(' – Countdown bis Tageslicht nicht verfügbar'));
  }
  return base + (Number.isFinite(clock.untilSunsetSeconds)
    ? tr(' – Sonnenuntergang in etwa {m} Min', { m: Math.ceil(clock.untilSunsetSeconds / 60) })
    : tr(' – Countdown bis Sonnenuntergang nicht verfügbar'));
}

// Chat-Command-Engine. Prefix und aktive Commands kommen aus den Einstellungen.
export function createCommands(app, rust, settings, polls, tracker,teamStats) {
  const cd = new Map(); // Cooldown pro Nutzer
  const S = () => settings.data;
  const ago = (ts) => fmtDur(Date.now() - ts);
  const keyOf = (d) => d.cmd ? slug(d.cmd) : slug(d.name);

  const findDevices = (q, types) => {
    const s = slug(q); if (!s) return []; if (!s) return [];
    const pool = rust.devices.filter((d) => d.chat !== false && (!types || types.includes(d.type)));
    const exact = pool.filter((d) => keyOf(d) === s || slug(d.group) === s);
    return exact.length ? exact : pool.filter((d) => keyOf(d).includes(s)); // Teilname reicht
  };
  const member = (q) => {
    const s = slug(q); if (!s) return null; const ms = rust.s.team.members;
    return ms.find((m) => slug(m.name) === s) || ms.find((m) => slug(m.name).includes(s));
  };
  const onOff = (v) => (v ? tr('an') : tr('aus'));
  const C = {
    help: { alias: ['hilfe', 'h', '?'], help: 'zeigt alle Commands', run: () => {
      const p = S().prefix; const names = Object.keys(C).filter((n) => !S().disabledCommands.includes(n));
      return tr('Commands: {list}', { list: names.map((n) => p + n).join(' ') });
    } },
    time: { alias: ['zeit'], help: 'Ingame-Uhrzeit', run: () => {
      return formatGameTime(rust, settings);
    } },
    pop: { alias: ['players'], help: 'Spielerzahl des Servers', run: () => {
      const i = rust.s.info; if (!i) return tr('Keine Serverdaten');
      return tr('{n}/{max} Spieler', { n: i.players, max: i.maxPlayers }) + (i.queued ? tr(', {n} in Warteschlange', { n: i.queued }) : '');
    } },
    queue: { alias: ['warteschlange'], help: 'Server queue size', run: () => Number.isFinite(rust.s.info?.queued) ? `Queue: ${rust.s.info.queued}` : tr('Keine Serverdaten') },
    server: { alias: ['servername'], help: 'Connected server name and population', run: () => rust.s.info ? `${rust.s.info.name}: ${rust.s.info.players}/${rust.s.info.maxPlayers}` : tr('Keine Serverdaten') },
    distance: { alias: ['dist'], help: 'distance <Name> — distance and compass bearing to an online teammate', run: c => {
      const from = rust.s.team.members.find(m => m.steamId === c.msg.steamId), to = member(c.args.join(' '));
      const route = measureRoute(from, to);
      if (!c.args.length || !from?.isOnline || !to?.isOnline || from.isAlive === false || to.isAlive === false || !route) return 'Usage: distance <online teammate name>. Both players need a current position.';
      if (!route.distance) return `${to.name}: 0 m, same position`;
      const bearing = Math.round(route.bearing) % 360;
      const direction = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(route.bearing / 45) % 8];
      return `${to.name}: ${Math.round(route.distance)} m · ${bearing}° ${direction}`;
    } },
    wipe: { alias: [], help: 'Zeit seit dem Wipe', run: () => rust.s.info ? tr('Wipe vor {t}', { t: fmtDur(Date.now() - rust.s.info.wipeTime * 1000) }) : tr('Keine Serverdaten') },
    team: { alias: ['online'], help: 'Teammitglieder & Positionen', run: () => rust.s.team.members.map((m) =>
      `${m.name}: ${!m.isOnline ? tr('offline') : !m.isAlive ? tr('tot') : m.afk ? tr('AFK ({grid})', { grid: m.grid }) : m.grid}`).join(' | ') || tr('Kein Team') },
    pos: { alias: ['where'], help: 'pos [name] — own grid or an online teammate’s grid', run: (c) => {
      const m = c.args.length
        ? member(c.args.join(' '))
        : rust.s.team.members.find(player => player.steamId === c.msg.steamId);
      if (!m) return tr('Mitglied nicht gefunden');
      if (!m.isOnline || m.isAlive === false || !m.grid) return `${m.name}: current grid unavailable`;
      return `${m.name}: ${m.grid}`;
    } },
    afk: { alias: [], help: 'wer ist AFK', run: () => { const a = rust.s.team.members.filter((m) => m.afk); return a.length ? tr('AFK: {list}', { list: a.map((m) => m.name).join(', ') }) : tr('Niemand ist AFK'); } },
    devices: { alias: ['geraete', 'geräte'], help: 'steuerbare Geräte', run: () => {
      const l = rust.devices.filter((d) => d.chat !== false && d.type === 'switch');
      return l.length ? l.map((d) => `${keyOf(d)} (${onOff(d.value)})`).join(', ') : tr('Keine Geräte für Chat freigegeben');
    } },
    on: { alias: ['an'], help: 'on <Gerät|Gruppe>', run: (c) => sw(c, true) },
    off: { alias: ['aus'], help: 'off <Gerät|Gruppe>', run: (c) => sw(c, false) },
    toggle: { alias: [], help: 'toggle <Gerät|Gruppe>', run: (c) => sw(c, null) },
    status: { alias: [], help: 'status <Gerät>', run: (c) => {
      const l = findDevices(c.args.join(' '), ['switch', 'alarm']); if (!l.length) return tr('Gerät nicht gefunden');
      return l.map((d) => `${d.name}: ${d.online === false ? tr('nicht erreichbar') : onOff(d.value)}`).join(' | ');
    } },
    upkeep: { alias: [], help: 'upkeep – Upkeep der Storage Monitors', run: () => {
      const l = rust.devices.filter((d) => d.type === 'storage' && d.chat !== false); if (!l.length) return tr('Keine Storage Monitors');
      return l.map((d) => `${d.name}: ${d.upkeepUntil ? fmtDur(d.upkeepUntil - Date.now()) : tr('kein Upkeep')}`).join(' | ');
    } },
    timer: { alias: [], help: 'timer <Name> <Minuten> | timer del <Name>', run: (c) => {
      const [a, b] = c.args;
      if (a === 'del' && b) { const n = app.data.timers.length; app.data.timers = app.data.timers.filter((t) => slug(t.name) !== slug(b)); app.save(); return n > app.data.timers.length ? tr('Timer {name} gelöscht', { name: b }) : tr('Timer nicht gefunden'); }
      const min = Number(b); if (!a || !(min > 0) || min > 1440) return tr('Nutzung: {p}timer <Name> <Minuten>', { p: S().prefix });
      app.data.timers.push({ id: Date.now(), name: a, endsAt: Date.now() + min * 60000, by: c.msg.name }); app.save();
      return tr('Timer „{name}“ läuft {n} Min', { name: a, n: min });
    } },
    timers: { alias: [], help: 'laufende Timer', run: () => app.data.timers.length ? app.data.timers.map((t) => `${t.name}: ${fmtDur(t.endsAt - Date.now())}`).join(' | ') : tr('Keine Timer') },
    leader: { alias: [], help: 'macht dich zum Teamleader (Bot-Account muss Leader sein)', run: async (c) => {
      if (rust.s.team.leader === c.msg.steamId) return tr('Du bist schon Leader');
      if (rust.server?.playerId && rust.s.team.leader !== String(rust.server.playerId)) {
        return 'The paired bot account must be the current team leader to transfer leadership.';
      }
      if (!rust.s.team.members.some(member => member.steamId === c.msg.steamId)) {
        return tr('Mitglied nicht gefunden');
      }
      await rust.promote(c.msg.steamId); return tr('{name} ist jetzt Leader', { name: c.msg.name });
    } },
    poll: { alias: ['umfrage'], help: 'poll [30s|2m] <Frage> | <Antwort 1> | <Antwort 2> – Umfrage starten (ohne Antworten: Ja/Nein)', run: (c) => {
      if (!c.args.length) return pollStatus() || tr('Keine Umfrage aktiv. Nutzung: {p}poll <Frage> | <Antwort 1> | <Antwort 2>', { p: S().prefix });
      const { seconds, question, options } = parsePollArgs(c.args);
      const r = polls.start({ question, options, seconds, by: c.msg.name });
      return chatCovered(c.channel) ? null : r.text; // sonst kommt die Ankündigung nicht in den Chat
    } },
    vote: { alias: ['v', 'stimme'], help: 'vote <Nr|Antwort> – in der laufenden Umfrage abstimmen', run: (c) => {
      const p = polls.active; if (!p) return tr('Gerade läuft keine Umfrage');
      const idx = polls.resolveOption(c.args.join(' '));
      if (idx < 0) return tr('Nutzung: {p}vote <1-{n}>', { p: S().prefix, n: p.options.length });
      const r = polls.vote(c.msg.steamId, c.msg.name, idx);
      const vars = { name: c.msg.name, option: r.option, n: r.total };
      if (r.changed) return r.total === 1 ? tr('{name} stimmt für „{option}“ (geändert) – {n} Stimme', vars) : tr('{name} stimmt für „{option}“ (geändert) – {n} Stimmen', vars);
      return r.total === 1 ? tr('{name} stimmt für „{option}“ – {n} Stimme', vars) : tr('{name} stimmt für „{option}“ – {n} Stimmen', vars);
    } },
    pollend: { alias: ['pollende'], help: 'laufende Umfrage vorzeitig beenden (Ersteller oder Teamleader)', run: (c) => {
      if (!polls.active) return tr('Gerade läuft keine Umfrage');
      if (!polls.canEnd(c.msg.steamId, c.msg.name)) return tr('Nur der Ersteller oder der Teamleader kann die Umfrage beenden');
      const r = polls.end('vorzeitig beendet'); return chatCovered(c.channel) ? null : r.text;
    } },
    clan: { alias: [], help: 'Clan-Übersicht (Name, Mitglieder, MOTD)', run: () => {
      const c = rust.clanView(); if (!c) return tr('Kein Clan gefunden (das Bot-Konto muss in einem Clan sein)');
      const on = c.members.filter((m) => m.online);
      const names = on.slice(0, 8).map((m) => m.name || `…${m.steamId.slice(-4)}`);
      const head = tr('Clan „{name}“: {n} Mitglieder, {on} online', { name: c.name, n: `${c.members.length}${c.max ? `/${c.max}` : ''}`, on: on.length });
      return `${head}${on.length ? ` (${names.join(', ')}${on.length > 8 ? ' …' : ''})` : ''}${c.motd ? ` – ${tr('MOTD: {m}', { m: c.motd })}` : ''}`;
    } },
    alive: { alias: ['lebt'], help: 'wie lange die Teammitglieder schon leben', run: () => {
      const now = Date.now();
      const l = rust.s.team.members.filter((m) => m.isOnline && m.isAlive && m.spawnTime > 1e9 && m.spawnTime * 1000 <= now + 60000);
      return l.length ? l.map((m) => `${m.name} ${fmtDur(now - m.spawnTime * 1000)}`).join(' | ') : tr('Keine Daten (niemand lebt/online oder Spawn-Zeit unbekannt)');
    } },
    track: { alias: ['verfolge'], help: 'track <Steam-ID> – logs when a player joins or leaves (without an ID: show list)', run: async (c) => {
      if (!c.args.length) return tracker.summary();
      const p = await tracker.add(c.args[0], c.msg.name);
      return tr('Tracke {name}: aktuell {state}. Ich melde mich, wenn sich das ändert', { name: p.name, state: p.online ? tr('online') : tr('offline') });
    } },
    untrack: { alias: [], help: 'untrack <Steam-ID|Name> – Tracking beenden', run: (c) => tr('Tracking beendet: {name}', { name: tracker.remove(c.args.join(' ')).name }) },
    stats: { alias: [], help: 'stats [name] [lifetime] – RustForNoobs team kills, deaths and KD', run: async(c) => {
      if(!teamStats)return 'Statistics collector unavailable.';
      const args=c.args||[],range=args.includes('lifetime')?'lifetime':'wipe';return teamStatsChat(await teamStats.get(range),args.filter(x=>x!=='lifetime'&&x!=='wipe').join(' '));
    } },
    deaths: { alias: ['tote', 'tode'], help: 'Observed team deaths since wipe', run: () => {
      const d = app.data.deaths; if (!d.length) return tr('Keine Tode seit dem Wipe');
      const n = new Map(); for (const x of d) n.set(x.name, (n.get(x.name) || 0) + 1);
      return tr('Tode seit Wipe: {list} (gesamt {n})', { list: [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' | '), n: d.length });
    } },
    prefix: { alias: [], help: 'aktuelles Prefix', run: () => tr('Aktuelles Prefix: {p}', { p: S().prefix }) },
  };

  // Umfrage-Ankündigungen laufen über das Event-System; ist Chat dort aus, antwortet der Command selbst
  const chatCovered = (channel) => channel !== 'clan' && !!S().announce?.poll?.chat;
  function pollStatus() {
    const p = polls.active; if (!p) return null;
    const c = polls.counts(p);
    return tr('Umfrage: {q} – {list} – noch {s} Sek.', { q: p.question, list: p.options.map((o, i) => `${i + 1}) ${o.text}: ${c[i]}`).join('  '), s: Math.max(0, Math.ceil((p.endsAt - Date.now()) / 1000)) });
  }

  async function sw(c, value) {
    const l = findDevices(c.args.join(' '), ['switch']); if (!l.length) return tr('Gerät nicht gefunden (siehe devices)');
    if (S().switchCommandsLeaderOnly && rust.s.team.leader !== c.msg.steamId) return tr('Nur der Teamleader darf schalten');
    for (const d of l) { await rust.setSwitch(d.entityId, value === null ? !d.value : value); app.audit(`Chat:${c.msg.name}`, `${d.name} -> ${d.value ? 'an' : 'aus'}`); }
    return l.map((d) => tr('{name} ist {state}', { name: d.name, state: onOff(d.value) })).join(', ');
  }

  const lookup = new Map();
  for (const [n, c] of Object.entries(C)) { lookup.set(n, n); for (const a of c.alias) lookup.set(a, n); }

  const teamActions = new Set(['on', 'off', 'toggle', 'leader', 'timer', 'poll', 'vote', 'pollend', 'track', 'untrack']);
  async function handle(msg, channel = 'team') {
    const s = S();
    if (!s.commandsEnabled || !msg.message.startsWith(s.prefix) || rust.isOwnEcho(msg.message)) return;
    const [raw, ...args] = msg.message.slice(s.prefix.length).trim().split(/\s+/);
    const name = lookup.get(String(raw).toLowerCase());
    if (!name || s.disabledCommands.includes(name)) return;
    const k = msg.steamId + name; if (Date.now() - (cd.get(k) || 0) < 1500) return; cd.set(k, Date.now());
    let out;
    try {
      if (channel === 'clan' && teamActions.has(name) && !rust.s.team.members.some(member => member.steamId === msg.steamId)) {
        out = 'This command requires membership in the paired account’s team.';
      } else {
        out = await C[name].run({ args, msg, channel });
      }
    } catch (e) {
      out = tr('Fehler: {msg}', { msg: e instanceof TError ? tr(e.key, e.vars) : e.message });
    }
    if (!out) return;
    const reply = `${s.botTag} ${out}`.trim();
    if (channel === 'clan') {
      for (const line of splitChat(reply)) await rust.sendClanChat(line);
    } else {
      rust.sendChat(reply);
    }
  }

  const list = () => Object.entries(C).map(([name, c]) => ({ name, alias: c.alias, help: c.help }));
  return { handle, list };
}
