import test from 'node:test';
import assert from 'node:assert/strict';
import { calloutScope, validateCalloutPosition } from '../src/callout-positions.js';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { calloutSiteKey, findCalloutOverride } from '../public/callout-identity.js';
test('callout corrections belong to a server, seed and world size', () => {
  assert.notEqual(calloutScope('a', { seed: 1, mapSize: 3750 }), calloutScope('a', { seed: 2, mapSize: 3750 }));
  assert.notEqual(calloutScope('a', { seed: 1, mapSize: 3750 }), calloutScope('b', { seed: 1, mapSize: 3750 }));
  assert.equal(calloutScope(null, { seed: 1, mapSize: 3750 }), null);
});

test('HTTP calibration enforces admin rights, persists changes and isolates a new wipe', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'orp-callout-http-'));
  process.env.DATA_DIR = dir;
  const auth = await import('../src/auth.js'), { createServer } = await import('../src/server.js');
  auth.addUser('editor', 'test-password-1', 'admin'); auth.addUser('reader', 'test-password-2', 'viewer');
  const rust = Object.assign(new EventEmitter(), { s: { serverId: 'a', info: { seed: 1, mapSize: 3750 }, map: { monuments: [{ token: 'launchsite' }] } } });
  const server = createServer({ app: { data: {}, save() {} }, rust, heat: {}, settings: { data: {} }, pairing: {}, commands: {}, polls: new EventEmitter(), mapjob: new EventEmitter() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await rm(dir, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.address().port}/api/monument-callouts`;
  const headers = (username) => ({ Cookie: `orp=${auth.makeToken({ username })}`, 'Content-Type': 'application/json' });
  const body = JSON.stringify({ scope: 'a:1:3750', token: 'launchsite', label: 'MAIN BUILDING', x: 1200, y: 900 });
  assert.equal((await fetch(url, { method: 'PUT', headers: headers('reader'), body })).status, 403);
  assert.equal((await fetch(url, { method: 'PUT', headers: headers('editor'), body })).status, 200);
  assert.equal((await (await fetch(url, { headers: headers('reader') })).json()).positions[0].x, 1200);
  const persisted = JSON.parse(await readFile(path.join(dir, 'callout-positions.json'), 'utf8'));
  assert.equal(persisted.scopes['a:1:3750'][0].label, 'MAIN BUILDING');
  rust.s.info.seed = 2;
  assert.equal((await (await fetch(url, { headers: headers('reader') })).json()).positions.length, 0);
  assert.equal((await fetch(url, { method: 'PUT', headers: headers('editor'), body })).status, 409);
  const reset = (username, scope) => fetch(url, { method: 'DELETE', headers: headers(username), body: JSON.stringify({ scope }) });
  assert.equal((await reset('reader', 'a:2:3750')).status, 403);
  assert.equal((await reset('editor', 'a:1:3750')).status, 409);
  assert.equal((await fetch(url, { method: 'PUT', headers: headers('editor'), body: body.replace('a:1:3750', 'a:2:3750') })).status, 200);
  assert.deepEqual(await (await reset('editor', 'a:2:3750')).json(), { scope: 'a:2:3750', removed: 1 });
  assert.equal((await (await fetch(url, { headers: headers('reader') })).json()).positions.length, 0);
  const afterReset = JSON.parse(await readFile(path.join(dir, 'callout-positions.json'), 'utf8'));
  assert.equal(afterReset.scopes['a:1:3750'].length, 1);
  assert.equal(afterReset.scopes['a:2:3750'], undefined);
  const sites = [{ token: 'harbor', x: 100, y: 200 }, { token: 'harbor', x: 1000, y: 1200 }];
  rust.s.map.monuments = sites;
  for (const [index, site] of sites.entries()) {
    const position = { scope: 'a:2:3750', token: 'harbor', label: 'CRANE', siteKey: calloutSiteKey(site), x: site.x + 5, y: site.y + 10 };
    assert.equal((await fetch(url, { method: 'PUT', headers: headers('editor'), body: JSON.stringify(position) })).status, 200);
  }
  const separate = (await (await fetch(url, { headers: headers('reader') })).json()).positions;
  assert.equal(separate.length, 2);
  assert.equal(findCalloutOverride(separate, sites[0], 'CRANE', sites).x, 105);
  assert.equal(findCalloutOverride(separate, sites[1], 'CRANE', sites).x, 1005);
});

test('legacy calibration stays usable for unique monuments but never crosses repeated locations', () => {
  const a = { token: 'harbor', x: 100, y: 200 }, b = { token: 'harbor', x: 900, y: 1100 };
  const legacy = { token: 'harbor', label: 'CRANE', x: 120, y: 220 };
  assert.equal(findCalloutOverride([legacy], a, 'CRANE', [a]), legacy);
  assert.equal(findCalloutOverride([legacy], a, 'CRANE', [a, b]), undefined);
  assert.equal(findCalloutOverride([legacy], b, 'CRANE', [a, b]), undefined);
  assert.throws(() => validateCalloutPosition(legacy, [a, b], 3750));
  assert.throws(() => validateCalloutPosition({ ...legacy, siteKey: 'foreign' }, [a, b], 3750));
  const exact = { ...legacy, siteKey: calloutSiteKey(a) };
  assert.deepEqual(validateCalloutPosition(exact, [a, b], 3750), exact);
  assert.equal(findCalloutOverride([legacy, exact], a, 'CRANE', [a]), exact);
});
test('callout corrections reject foreign monuments and non-finite or distant coordinates', () => {
  const monuments = [{ token: 'launchsite' }], valid = { token: 'launchsite', label: 'MAIN BUILDING', x: 1400, y: 900 };
  assert.deepEqual(validateCalloutPosition(valid, monuments, 3750), valid);
  for (const input of [{ ...valid, token: 'other' }, { ...valid, x: NaN }, { ...valid, y: 9000 }, { ...valid, label: '' }]) assert.throws(() => validateCalloutPosition(input, monuments, 3750));
});
