import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('HTTP Steam login verifies the provider, binds the browser, creates a viewer session and rejects replay', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orp-login-http-'));
  process.env.DATA_DIR = directory; process.env.PUBLIC_URL = 'https://orp.example.com'; process.env.COOKIE_SECURE = '1';
  const { createServer } = await import('../src/server.js');
  const auth = await import('../src/auth.js');
  const NS = 'http://specs.openid.net/auth/2.0', provider = 'https://steamcommunity.com/openid/login';
  let verifications = 0;
  const realFetch = globalThis.fetch;
  // createSteamLinker captures this transport. All HTTP requests below use realFetch.
  globalThis.fetch = async (url, options) => {
    assert.equal(url, provider); assert.equal(options.redirect, 'error');
    assert.equal(new URLSearchParams(options.body).get('openid.mode'), 'check_authentication');
    verifications++;
    return { ok: true, text: async () => `ns:${NS}\nis_valid:true\n` };
  };
  let server;
  try {
    server = createServer({ app: { data: {}, save() {}, audit() {} }, rust: Object.assign(new EventEmitter(), { s: {} }), heat: {}, settings: { data: {} }, pairing: {}, commands: {}, polls: new EventEmitter(), mapjob: new EventEmitter() });
  } finally { globalThis.fetch = realFetch; }
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await rm(directory, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = (route, options = {}) => realFetch(origin + route, { redirect: 'manual', ...options });
  const foreign = await request('/api/login/steam/start', { method: 'POST', headers: { Origin: 'https://foreign.example' } });
  assert.equal(foreign.status, 400);
  const begin = await request('/api/login/steam/start', { method: 'POST' });
  assert.equal(begin.status, 200);
  assert.match(begin.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.match(begin.headers.get('set-cookie'), /Secure/);
  const cookie = begin.headers.get('set-cookie').split(';')[0];
  const login = new URL((await begin.json()).url);
  assert.equal(login.origin, 'https://steamcommunity.com');
  const returnTo = new URL(login.searchParams.get('openid.return_to'));
  assert.equal(returnTo.pathname, '/api/login/steam/callback');
  const id = '76561198000000008', claimed = `https://steamcommunity.com/openid/id/${id}`;
  const assertion = new URLSearchParams({ state: returnTo.searchParams.get('state'),
    'openid.ns': NS, 'openid.mode': 'id_res', 'openid.op_endpoint': provider,
    'openid.claimed_id': claimed, 'openid.identity': claimed, 'openid.return_to': returnTo.href,
    'openid.response_nonce': `${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}test-login`,
    'openid.assoc_handle': 'test-handle', 'openid.sig': 'test-signature',
    'openid.signed': 'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle' });
  const callback = `/api/login/steam/callback?${assertion}`;
  const wrong = await request(callback, { headers: { Cookie: 'orp_steam_login=wrong-browser' } });
  assert.equal(wrong.headers.get('location'), '/?steamLoginError=1');
  assert.equal(verifications, 0); assert.equal(auth.listUsers().length, 0);
  const success = await request(callback, { headers: { Cookie: cookie } });
  assert.equal(success.status, 302); assert.equal(success.headers.get('location'), '/');
  assert.equal(verifications, 1);
  const sessionCookie = success.headers.getSetCookie().find((value) => value.startsWith('orp='));
  assert.ok(sessionCookie); assert.match(sessionCookie, /HttpOnly; SameSite=Lax/);
  const me = await request('/api/me', { headers: { Cookie: sessionCookie.split(';')[0] } });
  const account = await me.json();
  assert.equal(account.steamId, id); assert.equal(account.role, 'viewer');
  const replay = await request(callback, { headers: { Cookie: cookie } });
  assert.equal(replay.headers.get('location'), '/?steamLoginError=1');
  assert.equal(verifications, 1); assert.equal(auth.listUsers().length, 1);
});
