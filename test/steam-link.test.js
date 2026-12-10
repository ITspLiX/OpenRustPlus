import test from 'node:test';
import assert from 'node:assert/strict';
import { attachSteamId, createSteamLinker, steamOrigin } from '../src/steam-link.js';

const NS = 'http://specs.openid.net/auth/2.0', ENDPOINT = 'https://steamcommunity.com/openid/login', ID = '76561198000000001';
const clock = Date.parse('2026-11-12T10:00:00Z');
const context = { username: 'alice', sessionToken: 'browser-session-token', origin: 'https://orp.example.com' };
function responseFor(linker, changes = {}) {
  const start = new URL(linker.begin(context));
  const returnTo = start.searchParams.get('openid.return_to');
  const values = { state: new URL(returnTo).searchParams.get('state'), 'openid.ns': NS, 'openid.mode': 'id_res',
    'openid.op_endpoint': ENDPOINT, 'openid.claimed_id': `https://steamcommunity.com/openid/id/${ID}`, 'openid.identity': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.return_to': returnTo, 'openid.response_nonce': '2026-11-12T10:00:00Zunique', 'openid.assoc_handle': 'test-handle', 'openid.sig': 'test-signature',
    'openid.signed': 'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle', ...changes };
  return new URLSearchParams(values);
}

test('Steam linking binds state to the initiating session and verifies against the pinned provider', async () => {
  let calls = 0;
  const linker = createSteamLinker({ now: () => clock, fetchFn: async (url, options) => {
    calls++; assert.equal(url, ENDPOINT); assert.equal(options.redirect, 'error');
    const body = new URLSearchParams(options.body);
    assert.equal(body.get('openid.mode'), 'check_authentication'); assert.equal(body.has('state'), false);
    return { ok: true, text: async () => `ns:${NS}\nis_valid:true\n` };
  } });
  const assertion = responseFor(linker);
  await assert.rejects(linker.finish(assertion, { ...context, sessionToken: 'different-session' }), /another browser/);
  assert.equal(await linker.finish(assertion, context), ID);
  await assert.rejects(linker.finish(assertion, context), /expired/);
  assert.equal(calls, 1);
});

test('Steam linking rejects forged endpoints, unsigned fields, changed return URLs and stale assertions before network access', async () => {
  const invalid = [
    { 'openid.op_endpoint': 'https://attacker.example/openid' },
    { 'openid.signed': 'op_endpoint,return_to,response_nonce,assoc_handle' },
    { 'openid.return_to': 'https://attacker.example/callback' },
    { 'openid.claimed_id': `https://attacker.example/openid/id/${ID}` },
    { 'openid.identity': `https://steamcommunity.com/openid/id/76561198000000002` },
    { 'openid.response_nonce': '2026-11-11T10:00:00Zold' },
    { 'openid.response_nonce': '2026-11-12T11:00:00Zfuture' },
  ];
  for (const changes of invalid) {
    const linker = createSteamLinker({ now: () => clock, fetchFn: () => assert.fail('Untrusted assertion reached network verification') });
    await assert.rejects(linker.finish(responseFor(linker, changes), context), /Invalid or stale/);
  }
});

test('Steam linking fails closed on negative verification, duplicate parameters, expired state and nonce reuse', async () => {
  let current = clock;
  const linker = createSteamLinker({ now: () => current, fetchFn: async () => ({ ok: true, text: async () => `ns:${NS}\nis_valid:false\n` }) });
  await assert.rejects(linker.finish(responseFor(linker), context), /rejected/);
  const duplicate = responseFor(linker); duplicate.append('openid.identity', 'another');
  await assert.rejects(linker.finish(duplicate, context), /Invalid Steam/);
  const expired = responseFor(linker); current += 11 * 60000;
  await assert.rejects(linker.finish(expired, context), /expired/);
  const valid = createSteamLinker({ now: () => clock, fetchFn: async () => ({ ok: true, text: async () => `ns:${NS}\nis_valid:true\n` }) });
  assert.equal(await valid.finish(responseFor(valid), context), ID);
  await assert.rejects(valid.finish(responseFor(valid), context), /Invalid or stale/);
});

test('Steam linking accepts HTTPS deployments and loopback previews, and keeps Steam IDs unique', () => {
  assert.equal(steamOrigin('https://orp.example.com'), 'https://orp.example.com');
  assert.equal(steamOrigin('', '127.0.0.1:18082'), 'http://127.0.0.1:18082');
  assert.throws(() => steamOrigin('', 'attacker.example'), /PUBLIC_URL/);
  assert.throws(() => steamOrigin('http://orp.example.com'), /PUBLIC_URL/);
  assert.throws(() => steamOrigin('https://orp.example.com/path'), /PUBLIC_URL/);
  const users = [{ username: 'alice' }, { username: 'bob' }];
  attachSteamId(users, 'alice', ID);
  assert.equal(users[0].steamId, ID);
  assert.throws(() => attachSteamId(users, 'bob', ID), /already linked/);
  assert.throws(() => attachSteamId(users, 'alice', '76561198000000002'), /Unlink/);
});
