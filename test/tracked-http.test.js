import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('tracked-player HTTP panel requires membership and publishes adds/removals', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orp-tracked-http-'));
  process.env.DATA_DIR = directory; process.env.SESSION_SECRET = 'tracked-http-test-secret';
  const auth = await import('../src/auth.js');
  const { createServer } = await import('../src/server.js');
  auth.addUser('owner', 'test-password-1', 'admin');
  auth.addUser('member', 'test-password-2', 'member');
  auth.addUser('viewer', 'test-password-3', 'viewer');
  const app = { data: { tracked: [] }, save() {}, audit() {} };
  const rust = Object.assign(new EventEmitter(), { s: { status: 'connected', serverId: 'server-1' }, connected: true, devices: [] });
  const tracker = {
    list: [],
    async add(steamId, by) { const player = { steamId, name: 'A Player', online: false, by }; this.list.push(player); return player; },
    remove(steamId) { const player = this.list.find((item) => item.steamId === steamId); if (!player) throw new Error('not found'); this.list = this.list.filter((item) => item !== player); return player; },
  };
  const server = createServer({ app, rust, heat: {}, settings: { data: {} }, pairing: {}, commands: {}, tracker, polls: new EventEmitter(), mapjob: new EventEmitter() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await rm(directory, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const tokens = Object.fromEntries(['owner', 'member', 'viewer'].map((username) => [username, auth.makeToken({ username })]));
  const request = (method, route, username, body) => fetch(origin + route, { method, headers: { ...(username ? { Cookie: `orp=${tokens[username]}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await request('GET', '/api/tracked')).status, 401);
  assert.equal((await request('POST', '/api/tracked', 'viewer', { steamId: '76561198000000042' })).status, 403);
  assert.equal((await request('GET', '/api/tracked', 'viewer')).status, 200);
  const added = await request('POST', '/api/tracked', 'member', { steamId: '76561198000000042' });
  assert.equal(added.status, 200); assert.equal((await added.json()).player.name, 'A Player');
  const removed = await request('DELETE', '/api/tracked/76561198000000042', 'member');
  assert.equal(removed.status, 200); assert.deepEqual((await removed.json()).players, []);
});
