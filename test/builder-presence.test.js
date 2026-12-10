import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';

test('builder WebSockets publish Steam nicknames separately from account authorization identity', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orp-presence-'));
  process.env.DATA_DIR = directory;
  const auth = await import('../src/auth.js');
  const { createServer } = await import('../src/server.js');
  const steamId = '76561198000000001';
  auth.addUser('internal-account', 'test-password-1', 'viewer'); auth.linkSteamAccount('internal-account', steamId);
  auth.addUser('captain', 'test-password-2', 'member'); auth.addUser('mate', 'test-password-3', 'member');
  const rust = Object.assign(new EventEmitter(), { devices: [], clanView: () => null, s: { serverId: 'test-server', status: 'connected', chat: [], clanChat: [] } });
  const app = { data: { servers: [], deaths: [], notes: [], bases: [{ id: 'base', serverId: 'test-server' }], ships: [{ id: 'ship', serverId: 'test-server', createdBy: 'captain', builderEditors: ['captain', 'mate', 'internal-account'], plan: { pieces: [{ type: 'wheel' }] } }] }, save() {} };
  const realFetch = globalThis.fetch;
  let lookups = 0, server;
  globalThis.fetch = async (url) => {
    lookups++; assert.equal(url, `https://steamcommunity.com/profiles/${steamId}/?xml=1`);
    return new Response(`<profile><steamID64>${steamId}</steamID64><steamID><![CDATA[Display <Name>]]></steamID></profile>`);
  };
  try { server = createServer({ app, rust, heat: {}, settings: { data: {} }, pairing: {}, commands: {}, polls: Object.assign(new EventEmitter(), { view: () => ({}) }), mapjob: new EventEmitter() }); }
  finally { globalThis.fetch = realFetch; }
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const token = auth.makeToken({ username: 'internal-account' });
  const socket = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`, { headers: { Cookie: `orp=${token}` } });
  const clients = [socket];
  t.after(async () => { for (const client of clients) client.terminate(); await new Promise((resolve) => server.close(resolve)); await rm(directory, { recursive: true, force: true }); });
  const messages = []; socket.on('message', (raw) => messages.push(JSON.parse(raw)));
  await once(socket, 'open');
  async function waitFor(type) {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const message = messages.find((m) => m.t === type && m.participants?.some((p) => p.displayName === 'Display <Name>'));
      if (message) return message;
      await delay(10);
    }
    throw new Error(`No nickname received for ${type}`);
  }
  for (const malformed of ['null','[]','7','true','{"t":7}','{"t":{}}','{']) socket.send(malformed);
  socket.send(JSON.stringify({ t: 'baseJoin', baseId: 'base' }));
  const base = await waitFor('basePresence');
  assert.equal(base.participants[0].username, 'internal-account'); assert.equal(base.participants[0].role, 'viewer');
  socket.send(JSON.stringify({ t: 'shipJoin', shipId: 'ship' }));
  const ship = await waitFor('shipPresence');
  assert.equal(ship.participants[0].username, 'internal-account');
  assert.equal(auth.readToken(token).role, 'viewer'); assert.equal(lookups, 1);
  async function waitMessage(queue, predicate) {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) { const index = queue.findIndex(predicate); if (index >= 0) return queue.splice(index, 1)[0]; await delay(10); }
    throw new Error('Expected ship control message not received');
  }
  socket.send(JSON.stringify({ t: 'shipDriveStart', shipId: 'ship' }));
  await waitMessage(messages, (m) => m.t === 'shipDrive' && /build rights/.test(m.error || ''));
  async function connectMember(username) {
    const client = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`, { headers: { Cookie: `orp=${auth.makeToken({ username })}` } });
    const queue = []; client.on('message', (raw) => queue.push(JSON.parse(raw)));
    clients.push(client); await once(client, 'open');
    client.send(JSON.stringify({ t: 'shipJoin', shipId: 'ship' }));
    await waitMessage(queue, (m) => m.t === 'shipPresence');
    return { client, queue };
  }
  const captain = await connectMember('captain'), mate = await connectMember('mate');
  captain.client.send(JSON.stringify({ t: 'shipDriveStart', shipId: 'ship' }));
  await waitMessage(captain.queue, (m) => m.t === 'shipDrive' && m.driver === 'captain');
  mate.client.send(JSON.stringify({ t: 'shipDriveStart', shipId: 'ship' }));
  await waitMessage(mate.queue, (m) => m.t === 'shipDrive' && /already driving/.test(m.error || ''));
  mate.queue.length = 0;
  auth.setRole('captain', 'viewer');
  captain.client.send(JSON.stringify({ t: 'shipDriveInput', shipId: 'ship', throttle: 1, steering: 1 }));
  await waitMessage(mate.queue, (m) => m.t === 'shipDrive' && m.driver === null);
  mate.client.send(JSON.stringify({ t: 'shipDriveStart', shipId: 'ship' }));
  await waitMessage(mate.queue, (m) => m.t === 'shipDrive' && m.driver === 'mate');
  messages.length = 0; mate.client.close();
  await waitMessage(messages, (m) => m.t === 'shipDrive' && m.driver === null && m.controls === null);
  auth.setRole('captain', 'member');
  captain.client.send(JSON.stringify({t:'shipDriveStart',shipId:'ship'}));
  await waitMessage(messages,(m)=>m.t==='shipDrive'&&m.driver==='captain');
  messages.length=0;
  auth.setRole('captain','viewer');
  rust.emit('chat',{text:'Trigger live permission refresh'});
  await waitMessage(messages,(m)=>m.t==='shipDrive'&&m.driver===null);
  captain.client.send(JSON.stringify({t:'baseJoin',baseId:'base'}));
  const livePresence=await waitMessage(messages,(m)=>m.t==='basePresence'&&m.participants?.some(p=>p.username==='captain'));
  assert.equal(livePresence.participants.find(p=>p.username==='captain').role,'viewer');
  const closed=once(captain.client,'close');
  auth.deleteUser('captain');
  const remaining=[];captain.client.on('message',(raw)=>remaining.push(JSON.parse(raw)));
  rust.emit('chat',{text:'This must not reach the removed account'});
  assert.equal((await closed)[0],1008);
  assert.equal(remaining.some(m=>m.t==='chat'&&m.msg.text==='This must not reach the removed account'),false);
  const oversized = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws`, {headers:{Cookie:`orp=${token}`}});
  clients.push(oversized); await once(oversized,'open');
  const oversizeClosed=once(oversized,'close'); oversized.send('x'.repeat(16385));
  assert.equal((await oversizeClosed)[0],1009);
  assert.equal((await realFetch(`http://127.0.0.1:${server.address().port}/health`)).status,200);

});
