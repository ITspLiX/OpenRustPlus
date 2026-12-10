import test from 'node:test';
import assert from 'node:assert/strict';
import { createSteamFriends } from '../src/steam-friends.js';

const KEY = 'a'.repeat(32), OWNER = '76561198000000001', FRIEND = '76561198000000002', VIEWER = '76561198000000003', UNLINKED = '76561198000000004';
const json = (body, status = 200) => ({ ok: status === 200, status, text: async () => JSON.stringify(body) });
const entry = (steamid) => ({ steamid, relationship: 'friend', friend_since: 12345 });

test('Steam friend picker matches verified local accounts, protects the API key, and rechecks roles after cached reads', async () => {
  const requests = [];
  const users = [{ username: 'friend', steamId: FRIEND, role: 'member' }, { username: 'viewer', steamId: VIEWER, role: 'viewer' }];
  const service = createSteamFriends({ getKey: () => KEY, fetchFn: async (url, options) => {
    const request = new URL(url); requests.push(request);
    assert.equal(request.origin, 'https://api.steampowered.com'); assert.equal(options.redirect, 'error');
    assert.equal(request.searchParams.get('key'), KEY);
    if (request.pathname.includes('GetFriendList')) {
      assert.equal(request.searchParams.get('steamid'), OWNER); assert.equal(request.searchParams.get('relationship'), 'friend');
      return json({ friendslist: { friends: [entry(FRIEND), entry(FRIEND), entry(VIEWER), entry(UNLINKED), entry(OWNER), entry('invalid'), null, { relationship: 'friend', steamid: 76561198000000002 }] } });
    }
    assert.deepEqual(request.searchParams.get('steamids').split(','), [FRIEND, VIEWER]);
    return json({ response: { players: [{ steamid: FRIEND, personaname: 'Anna\u0000' }, { steamid: VIEWER, personaname: 'Ben' }, { steamid: UNLINKED, personaname: 'Unexpected user' }] } });
  } });
  const result = await service.getCandidates(OWNER, users);
  assert.equal(result.state, 'ready'); assert.equal(result.totalFriends, 3); assert.equal(result.unlinkedFriends, 1);
  assert.deepEqual(result.friends.map((friend) => [friend.name, friend.canInvite]), [['Anna', true], ['Ben', false]]);
  assert.equal(JSON.stringify(result).includes(KEY), false); assert.equal(JSON.stringify(result).includes(UNLINKED), false);
  users[0].role = 'viewer';
  assert.equal((await service.getCandidates(OWNER, users)).friends[0].canInvite, false);
  assert.equal(requests.length, 2);
});

test('Steam friend API handles missing configuration, private lists, rate limits, and failures without exposing secret URLs', async () => {
  let key = '', calls = 0, clock = 0;
  const service = createSteamFriends({ getKey: () => key, now: () => clock, fetchFn: async () => { calls++; return json({}, 401); } });
  assert.equal((await service.getCandidates(null, [])).state, 'link_required');
  assert.equal((await service.getCandidates(OWNER, [])).state, 'unconfigured'); assert.equal(calls, 0);
  key = KEY;
  assert.equal((await service.getCandidates(OWNER, [])).state, 'private');
  assert.equal((await service.getCandidates(OWNER, [])).state, 'private'); assert.equal(calls, 1);
  clock = 30001; await service.getCandidates(OWNER, []); assert.equal(calls, 2);
  for (const response of [() => json({}, 429), () => { throw new Error(`Network failure with https://api.steampowered.com/?key=${KEY}`); }, () => json({ bad: 'schema' })]) {
    const failing = createSteamFriends({ getKey: () => KEY, fetchFn: async () => response() });
    const result = await failing.getCandidates(OWNER, []);
    assert.notEqual(result.state, 'ready'); assert.equal(JSON.stringify(result).includes(KEY), false); assert.deepEqual(result.friends, []);
  }
});

test('Steam friends batches names at 100, coalesces simultaneous loads, and invalidates caches when keys change', async () => {
  const ids = Array.from({ length: 205 }, (_, i) => (76561198000000100n + BigInt(i)).toString());
  const users = ids.map((steamId) => ({ steamId, role: 'member' }));
  let key = KEY, listCalls = 0, summaryCalls = 0;
  const service = createSteamFriends({ getKey: () => key, fetchFn: async (url) => {
    const request = new URL(url);
    if (request.pathname.includes('GetFriendList')) { listCalls++; return json({ friendslist: { friends: ids.map(entry) } }); }
    summaryCalls++; const batch = request.searchParams.get('steamids').split(','); assert.ok(batch.length <= 100);
    return json({ response: { players: batch.map((steamid) => ({ steamid, personaname: `Friend ${steamid}` })) } });
  } });
  const results = await Promise.all([service.getCandidates(OWNER, users), service.getCandidates(OWNER, users)]);
  assert.equal(results[0].friends.length, 205); assert.deepEqual(results[0], results[1]); assert.equal(listCalls, 1); assert.equal(summaryCalls, 3);
  key = 'b'.repeat(32); await service.getCandidates(OWNER, users); assert.equal(listCalls, 2); assert.equal(summaryCalls, 6);
  service.clear(); await service.getCandidates(OWNER, users); assert.equal(listCalls, 3);
});

test('Steam names failing to load still leave verified friends selectable by ID', async () => {
  const service = createSteamFriends({ getKey: () => KEY, fetchFn: async (url) => new URL(url).pathname.includes('GetFriendList')
    ? json({ friendslist: { friends: [entry(FRIEND)] } }) : json({}, 503) });
  const result = await service.getCandidates(OWNER, [{ steamId: FRIEND, role: 'member' }]);
  assert.equal(result.state, 'ready'); assert.equal(result.friends[0].name, FRIEND); assert.equal(result.friends[0].canInvite, true);
});
