import test from 'node:test';
import assert from 'node:assert/strict';
import { publicSettings } from '../src/public-settings.js';

test('Admin settings expose only configured flags for secret values', () => {
  const secret = 'https://discord.com/api/webhooks/123/secret-token';
  const out = publicSettings({ discordWebhook: secret, rustmapsApiKey: 'secret-key', discordBotToken: 'bot-secret', steamWebApiKey: 'steam-secret', prefix: '!' });
  assert.equal(out.discordWebhookSet, true);
  assert.equal(out.rustmapsKeySet, true);
  assert.equal(out.prefix, '!');
  assert.equal(JSON.stringify(out).includes(secret), false);
  assert.equal(JSON.stringify(out).includes('secret-key'), false);
  assert.equal(Object.hasOwn(out, 'discordWebhook'), false);
  assert.equal(out.discordBotTokenSet, true);
  assert.equal(JSON.stringify(out).includes('bot-secret'), false);
  assert.equal(Object.hasOwn(out, 'discordBotToken'), false);
  assert.equal(out.steamWebApiKeySet, true);
  assert.equal(Object.hasOwn(out, 'steamWebApiKey'), false);
  assert.equal(JSON.stringify(out).includes('steam-secret'), false);
});
