import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fcmRegister } from '../public/tools/rustplus-config.mjs';

test('registration fails before network access when the client key is missing', async () => {
  let called = false;
  await assert.rejects(fcmRegister({ apiKey: '', fetchFn: async () => { called = true; } }), /RUSTPLUS_FIREBASE_API_KEY/);
  assert.equal(called, false);
});

test('registration sends only the supplied key and does not embed a Google API key', async () => {
  let sent;
  await assert.rejects(fcmRegister({ apiKey: 'test-client-key', fetchFn: async (_url, options) => {
    sent = options.headers['x-goog-api-key'];
    return new Response('{}');
  } }), /no-installation-token/);
  assert.equal(sent, 'test-client-key');
  assert.doesNotMatch(readFileSync(new URL('../public/tools/rustplus-config.mjs', import.meta.url), 'utf8'), /AIza[A-Za-z0-9_-]{20,}/);
});
