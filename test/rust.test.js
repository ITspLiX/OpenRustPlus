import test from 'node:test';
import assert from 'node:assert/strict';
import { RustManager } from '../src/rust.js';

const mk = () => {
  const app = { data: { servers: [], wipes: {}, deaths: [] }, save() {} };
  const rust = new RustManager({ app, settings: { data: { afkMinutes: 5, heatmapSampleSeconds: 5 } }, heat: {}, demo: true });
  const events = []; rust.on('event', (e) => events.push(e));
  return { rust, events };
};

test('Tag/Nacht-Wechsel wird einmal gemeldet, der Start nicht', () => {
  const { rust, events } = mk();
  const set = (time) => { rust.s.time = { time, sunrise: 7, sunset: 19 }; rust.checkDayNight(); };
  set(10); assert.equal(events.length, 0);       // erster Wert: nur merken
  set(15); assert.equal(events.length, 0);       // weiter Tag
  set(19.5); assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'daynight'); assert.match(events[0].text, /Night.*07:00/);
  set(23); assert.equal(events.length, 1);
  set(7.2); assert.equal(events.length, 2); assert.match(events[1].text, /Day.*19:00/);
});

test('Clan: Rollen, Sortierung, Zeitstempel (Sekunden/Millisekunden), Namen', () => {
  const { rust } = mk();
  const now = Math.floor(Date.now() / 1000);
  rust.applyClan({ clanId: 1, name: 'X', created: now - 100, creator: '76561198000000001', motd: 'hi', maxMemberCount: 50,
    roles: [{ roleId: 1, rank: 0, name: 'Leader' }, { roleId: 2, rank: 5, name: 'Mitglied' }],
    members: [{ steamId: '76561198000000002', roleId: 2, joined: now, lastSeen: now * 1000, online: false },
              { steamId: '76561198000000001', roleId: 1, joined: now, lastSeen: 0, online: true },
              { steamId: '76561198000000003', roleId: 2, joined: now, lastSeen: now, online: true }] });
  rust.known.set('76561198000000001', 'Chris');
  const v = rust.clanView();
  assert.deepEqual(v.members.map((m) => m.steamId), ['76561198000000001', '76561198000000003', '76561198000000002']); // Rang, dann online
  assert.equal(v.members[0].name, 'Chris'); assert.equal(v.members[1].name, null);
  assert.equal(v.members[2].lastSeen, now * 1000);   // Millisekunden bleiben Millisekunden
  assert.equal(v.members[1].lastSeen, now * 1000);   // Sekunden werden umgerechnet
  assert.equal(v.members[0].lastSeen, null);
  assert.equal(v.creatorName, 'Chris');
});

test('Kein Clan: clanView() ist null', () => {
  const { rust } = mk();
  rust.applyClan(null); assert.equal(rust.clanView(), null);
});

test('demo server cannot be removed while demo mode is enabled', () => {
  const { rust } = mk();
  const demoServer = rust.upsertServer({ ip: 'demo', port: 0, playerId: '76561198000000001', playerToken: '0', name: 'DEMO' });
  assert.throws(() => rust.removeServer(demoServer.id), /demo Rust server cannot be removed/i);
  assert.equal(rust.servers.some((server) => server.id === demoServer.id), true);
});

test('paired Rust server map image is fetched directly with getMap on connect', async () => {
  const { rust } = mk();
  const image = Buffer.from('real-server-map-image');
  const sv = rust.upsertServer({ ip: 'rust.example', port: 28082, playerId: '76561198000000001', playerToken: 'token' });
  rust.s.serverId = sv.id;
  rust.heat.attach = () => {};
  rust.pollTime = async () => {};
  rust.refreshDevices = async () => {};
  rust.loadClan = async () => {};
  rust.poll = () => {};
  const requests = [];
  rust.req = async (request) => {
    requests.push(request);
    if (request.getInfo) return { info: { name: 'Paired server', mapSize: 3000, wipeTime: 1, players: 1, maxPlayers: 200, queuedPlayers: 0, seed: 2, map: 'Procedural Map', url: '' } };
    if (request.getMap) return { map: { width: 1200, height: 1200, oceanMargin: 100, background: '#123aBC', jpgImage: image, monuments: [{ token: 'launchsite', x: 100, y: 200 }] } };
    throw new Error('Unexpected Rust+ request');
  };
  await rust.onConnected();
  assert.ok(requests.some((request) => request.getMap));
  assert.deepEqual(rust.s.mapImg, image);
  assert.equal(rust.s.map.width, 1200);
  assert.equal(rust.s.map.background, '#123aBC');
  assert.equal(rust.s.map.monuments[0].token, 'launchsite');
});

test('periodic Rust info refresh detects a new map seed and reloads the matching map', async () => {
  const { rust } = mk();
  const sv = rust.upsertServer({ ip: 'rust.example', port: 28082, playerId: '76561198000000001', playerToken: 'token' });
  rust.s.serverId = sv.id; rust.s.status = 'connected';
  rust.s.info = { name: 'Paired server', mapSize: 3750, wipeTime: 1, players: 1, maxPlayers: 200, queued: 0, seed: 2594351918, map: 'Procedural Map', url: '' };
  rust.s.mapVersion = 1; rust.s.markers = [{ id: 'old-map-marker' }];
  rust.heat.attach = (...args) => { rust.attached = args; };
  const image = Buffer.from('map-for-current-seed');
  const requests = [];
  rust.client = {};
  rust.req = async (request) => {
    requests.push(request);
    if (request.getInfo) return { info: { name: 'Paired server', mapSize: 3750, wipeTime: 2, players: 2, maxPlayers: 200, queuedPlayers: 0, seed: 2308958058, map: 'Procedural Map', url: '' } };
    if (request.getMap) return { map: { width: 1200, height: 1200, oceanMargin: 0, jpgImage: image, monuments: [{ token: 'launchsite', x: 50, y: 60 }] } };
    throw new Error('Unexpected Rust+ request');
  };
  assert.equal(await rust.refreshServerInfo(), true);
  assert.equal(rust.s.info.seed, 2308958058);
  assert.equal(rust.s.info.wipeTime, 2);
  assert.deepEqual(rust.s.mapImg, image);
  assert.equal(rust.s.mapVersion, 2);
  assert.deepEqual(rust.s.markers, []);
  assert.deepEqual(rust.attached, ['rust.example_28082', 3750, 2]);
  assert.equal(requests.some((request) => request.getMap), true);
});


test('team headings use explicit matching player-marker rotation, including zero, without guessing absent fields', () => {
 const {rust}=mk();rust.s.team.members=[{steamId:'123',x:1,y:2}];
 rust.applyMarkers([{type:1,steamId:'123',x:1,y:2}]);assert.equal(rust.s.team.members[0].heading,undefined);
 rust.applyMarkers([{type:1,steamId:'999',x:1,y:2,rotation:90}]);assert.equal(rust.s.team.members[0].heading,undefined);
 rust.applyMarkers([{type:1,steamId:'123',x:1,y:2,rotation:0}]);assert.equal(rust.s.team.members[0].heading,0);assert.ok(rust.s.team.members[0].headingAt>0);
});

test('night transition announces real-time sunrise countdown once and handles midnight',()=>{
 const {rust,events}=mk();const tick=time=>{rust.s.time={time,sunrise:7,sunset:19,dayLengthMinutes:60};rust.checkDayNight();};tick(18);tick(19);tick(23);tick(1);
 assert.equal(events.length,1);assert.equal(events[0].phase,'night');assert.match(events[0].text,/daylight in about 30 min.*07:00/i);
 tick(7);assert.equal(events.length,2);assert.equal(events[1].phase,'day');
});
test('invalid sunrise data never invents a transition or countdown',()=>{const {rust,events}=mk();rust.s.time={time:10,sunrise:7,sunset:19};rust.checkDayNight();rust.s.time={time:20,sunrise:NaN,sunset:19};rust.checkDayNight();assert.equal(events.length,0);assert.equal(rust.dayPrev,true);});

test('team travel heading uses successive positions and clears when stopping or respawning', t => {
  const { rust } = mk();
  rust.heat.record = () => {};
  t.mock.method(Date, 'now', () => now);
  let now = 10000;
  const player = { steamId: '123', name: 'Alice', isOnline: true, isAlive: true, spawnTime: 1 };
  const update = (x, y, extra) => {
    rust.applyTeam({ leaderSteamId: '123', members: [{ ...player, x, y, ...extra }] });
    now += 3000;
    return rust.s.team.members[0].travelHeading;
  };
  assert.equal(update(100, 100), undefined);
  assert.equal(update(110, 100), 90);
  assert.equal(update(110, 110), 0);
  assert.equal(update(110, 110), undefined);
  assert.equal(update(2000, 2000), undefined);
  assert.equal(update(2010, 2000, { spawnTime: 2 }), undefined);
});
