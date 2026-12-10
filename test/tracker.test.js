import test from 'node:test';
import assert from 'node:assert/strict';
import { Tracker, TRACK } from '../src/tracker.js';

const SID = '76561198000000042';

// Fake-BattleMetrics: steht für /servers und /players. state.online steuert den Online-Status.
function mk({ serverName = 'My Server', serverIp = '1.2.3.4' } = {}) {
  const calls = []; const events = []; const state = { online: true, fail: false, status: 200, onServer: true };
  const fetchFn = async (url) => {
    const u = new URL(url); calls.push(u.pathname + '?' + u.searchParams.get('filter[search]'));
    if (state.fail) throw new Error('netz weg');
    if (state.status !== 200) return { ok: false, status: state.status, json: async () => ({}) };
    const body = u.pathname === '/servers'
      ? { data: [{ id: '7', attributes: { name: 'Other', ip: '9.9.9.9' } }, { id: '42', attributes: { name: serverName, ip: serverIp } }] }
      : u.searchParams.get('filter[search]') === SID
        ? { data: [{ id: '1', attributes: { name: '<b>Raider</b>' }, relationships: { identifiers: { data: [{ id: 'x' }] }, servers: { data: state.onServer ? [{ id: '42', meta: { online: state.online } }, { id: '99', meta: { online: true } }] : [] } } }],
            included: [{ type: 'identifier', id: 'x', attributes: { identifier: SID } }] }
        : { data: [], included: [] };
    return { ok: true, status: 200, json: async () => body };
  };
  const app = { data: {}, save() {} };
  const rust = { event: (k, t) => events.push([k, t]), connected: true, server: { ip: serverIp }, s: { info: { name: serverName } }, settings: { data: { prefix: '!' } } };
  return { tr: new Tracker({ app, rust, fetchFn }), calls, events, state, rust, app };
}

test('Ungültige Steam-ID wird abgelehnt', async () => {
  const { tr, calls } = mk();
  for (const bad of ['', 'abc', '12345', '7656119800000004', '765611980000000421']) await assert.rejects(tr.add(bad, 'x'), /gültige Steam-ID/);
  assert.equal(calls.length, 0); // kein Netzwerkzugriff bei ungültiger Eingabe
});

test('Hinzufügen: Name ohne Tags, nur Status des aktuellen Servers zählt', async () => {
  const { tr, state } = mk();
  let p = await tr.add(SID, 'Anna');
  assert.equal(p.name, 'Raider'); assert.equal(p.online, true);   // Online auf Server 99 allein würde nicht reichen
  tr.remove(SID); state.online = false;
  p = await tr.add(SID, 'Anna'); assert.equal(p.online, false);      // auf 42 offline, obwohl auf 99 online
  tr.remove(SID); state.onServer = false;
  assert.equal((await tr.add(SID, 'Anna')).online, false);           // nie auf diesem Server gesehen -> offline
});

test('Server wird per Name und IP gefunden und gemerkt', async () => {
  const { tr, calls } = mk();
  await tr.add(SID, 'a'); tr.remove(SID); await tr.add(SID, 'a');
  assert.equal(calls.filter((c) => c.startsWith('/servers')).length, 1);
  const none = mk({ serverName: 'Unbekannt' });
  none.rust.s.info.name = 'Etwas ganz anderes';
  await assert.rejects(none.tr.add(SID, 'a'), /nicht gelistet/);
});

test('Spieler unbekannt, doppelt, Limit', async () => {
  const { tr } = mk();
  await assert.rejects(tr.add('76561198111111111', 'a'), /nicht gefunden/);
  await tr.add(SID, 'a');
  await assert.rejects(tr.add(SID, 'a'), /schon getrackt/);
  for (let i = 0; i < TRACK.max - 1; i++) tr.list.push({ steamId: `x${i}`, name: `n${i}`, online: false });
  tr.list.splice(0, 0);
  await assert.rejects(tr.add('76561198000000043', 'a'), /höchstens 5/);
});

test('Meldung genau einmal beim Wechsel online ↔ offline', async () => {
  const { tr, events, state } = mk();
  await tr.add(SID, 'a'); tr.list[0].since = Date.now() - 125000;
  await tr.tick(); await tr.tick(); assert.equal(events.length, 0);   // unverändert: keine Meldung
  state.online = false;
  await tr.tick(); await tr.tick();
  assert.equal(events.length, 1); assert.equal(events[0][0], 'track');
  assert.match(events[0][1], /Raider went offline/);
  state.online = true; await tr.tick();
  assert.equal(events.length, 2); assert.match(events[1][1], /Raider went online/);
});

test('Netzwerkfehler und Limit (429) ändern den Zustand nicht und melden nichts', async () => {
  const { tr, events, state } = mk();
  await tr.add(SID, 'a');
  state.fail = true; await tr.tick();
  state.fail = false; state.status = 429; await tr.tick();
  state.status = 500; await tr.tick();
  assert.equal(events.length, 0); assert.equal(tr.list[0].online, true);
  state.status = 429; state.online = true;
  tr.list.pop(); await assert.rejects(tr.add(SID, 'a'), /zu viele Anfragen/);
});

test('Kein Polling ohne Verbindung oder ohne getrackte Spieler', async () => {
  const { tr, calls, rust } = mk();
  await tr.tick(); assert.equal(calls.length, 0);
  await tr.add(SID, 'a'); const n = calls.length; rust.connected = false; await tr.tick(); assert.equal(calls.length, n);
});

test('Entfernen per ID und Name, Liste und Zusammenfassung', async () => {
  const { tr } = mk();
  assert.match(tr.summary(), /Nobody is being tracked/);
  await tr.add(SID, 'a'); assert.match(tr.summary(), /Tracked: Raider \(online\)/);
  assert.throws(() => tr.remove('Niemand'), /nicht getrackt/);
  assert.equal(tr.remove('raider').steamId, SID); assert.equal(tr.list.length, 0);
});

test('Mehrere Ticks gleichzeitig laufen nicht parallel', async () => {
  const { tr, calls } = mk();
  await tr.add(SID, 'a'); const n = calls.length;
  await Promise.all([tr.tick(), tr.tick(), tr.tick()]);
  assert.equal(calls.length - n, 1); // ein Spieler, eine Abfrage
});

test('Token wird als Bearer-Header gesendet', async () => {
  let hdr;
  const app = { data: {}, save() {} };
  const rust = { event() {}, connected: true, s: { info: { name: 'S' } }, server: {} };
  const tr = new Tracker({ app, rust, token: 'abc', fetchFn: async (_u, o) => { hdr = o.headers; return { ok: true, status: 200, json: async () => ({ data: [] }) }; } });
  await tr.api('/servers', {}); assert.equal(hdr.Authorization, 'Bearer abc');
});

test('Steam profile nickname takes priority over BattleMetrics display markup', async () => {
  const { tr } = mk(); tr.steamNickname = async () => 'Steam Nickname';
  const player = await tr.add(SID, 'admin');
  assert.equal(player.name, 'Steam Nickname');
  assert.equal(tr.list[0].name, 'Steam Nickname');
});

test('Serverwechsel leert die Liste, keine falschen Meldungen', async () => {
  const { tr, events, rust, state } = mk();
  rust.s.serverId = 'A';
  await tr.add(SID, 'a'); assert.equal(tr.list.length, 1);
  rust.s.serverId = 'B'; state.online = false;
  await tr.tick();
  assert.equal(tr.list.length, 0); assert.equal(events.length, 0);
  assert.match(tr.summary(), /Nobody is being tracked/);
  rust.s.serverId = 'A'; await tr.add(SID, 'a'); assert.equal(tr.list.length, 1); // wieder auf Server A: neu möglich
});
