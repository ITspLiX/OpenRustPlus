import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('local map sync codes remain retryable after an invalid upload', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'orp-map-sync-http-'));
  process.env.DATA_DIR = dir; process.env.DEMO_MODE = '0';
  const auth = await import('../src/auth.js'), { createServer } = await import('../src/server.js');
  auth.addUser('map-admin', 'test-password-1', 'admin');
  const rust = Object.assign(new EventEmitter(), { server: { ip: '127.0.0.1', port: 28015 }, s: { status: 'connected', serverId: 'server-a', info: { mapSize: 3750, seed: 2594351918 } }, async refreshServerInfo() { this.refreshed = true; return true; } });
  const server = createServer({ app: { data: {}, save() {}, audit() {} }, rust, heat: {}, settings: { data: {} }, pairing: {}, commands: {}, polls: new EventEmitter(), mapjob: new EventEmitter() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await rm(dir, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const cookie = `orp=${auth.makeToken({ username: 'map-admin' })}`;
  const filename = 'procedural__3750_mapid_2308958058.map';
  const check = await fetch(origin + '/api/resources/map/check', {
    method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
  });
  assert.equal(check.status, 200);
  const target = await check.json();
  assert.equal(target.filenameSeed, '2308958058');
  const manual = async (confirmed, serverId = target.serverId) => {
    const headers = {
      Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-Map-Filename': filename,
      'X-Map-Upload-Target': encodeURIComponent(JSON.stringify({ ...target, serverId })),
    };
    if (confirmed) headers['X-Map-Seed-Override'] = 'user-confirmed';
    const response = await fetch(origin + '/api/resources/map', { method: 'POST', headers, body: 'not-a-map' });
    assert.equal(response.status, 400);
    return (await response.json()).error;
  };
  assert.match(await manual(false), /filename does not match/);
  assert.match(await manual(true, 'other-server'), /server changed/);
  assert.doesNotMatch(await manual(true), /filename does not match|seed override/);
  const issuedResponse = await fetch(origin + '/api/resources/map-sync-code', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(issuedResponse.status, 200);
  assert.equal(rust.refreshed, true);
  const issued = await issuedResponse.json();
  assert.equal(issued.mapSize, 3750); assert.equal(issued.seed, '2594351918');
  const authorization = { Authorization: `Bearer ${issued.code}` };
  const info = await fetch(origin + '/api/resources/map/sync-info', { headers: authorization });
  assert.equal(info.status, 200); assert.equal(info.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await info.json(), { mapSize: 3750, seed: '2594351918', expiresAt: issued.expiresAt });
  assert.equal(JSON.stringify(await (await fetch(origin + '/api/resources/map/sync-info', { headers: authorization })).json()).includes('map-admin'), false);

  const upload = (allowSeedMismatch = false) => fetch(origin + '/api/resources/map-sync', { method: 'POST', headers: { ...authorization, 'Content-Type': 'application/octet-stream', 'X-Map-Filename': encodeURIComponent('procedural__3750_mapid_2308958058.map'), ...(allowSeedMismatch ? { 'X-Map-Seed-Override': 'user-confirmed' } : {}) }, body: Buffer.from('not-a-map') });
  const rejectedMismatch = await upload();
  assert.equal(rejectedMismatch.status, 400);
  assert.match((await rejectedMismatch.json()).error, /does not match the active server seed/);
  const confirmedMismatch = await upload(true);
  assert.equal(confirmedMismatch.status, 400); // explicit confirmation passes identity validation and reaches map parsing
  assert.match((await confirmedMismatch.json()).error, /Map file could not be read/);
  assert.equal((await fetch(origin + '/api/resources/map/sync-info', { headers: authorization })).status, 200);
  assert.equal((await upload(true)).status, 400); // a corrected file can still use this code
  assert.equal((await fetch(origin + '/api/resources/map/sync-info', { headers: authorization })).status, 200);
});
