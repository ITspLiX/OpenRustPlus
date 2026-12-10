import test from 'node:test';
import assert from 'node:assert/strict';
import { discordOk, createDiscordSender } from '../src/discord.js';

const url = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijk';

test('Discord webhook URLs are limited to HTTPS Discord webhook endpoints', () => {
  assert.equal(discordOk(url), true);
  assert.equal(discordOk('https://discordapp.com/api/webhooks/123/token'), true);
  for (const bad of ['http://discord.com/api/webhooks/123/x', 'https://discord.com.evil.test/api/webhooks/123/x', 'https://discord.com/api/webhooks/123/x?x=1', 'https://user@discord.com/api/webhooks/123/x', 'https://discord.com:444/api/webhooks/123/x', 'https://discord.com/api/users/@me']) assert.equal(discordOk(bad), false, bad);
});

test('Discord sender suppresses mentions, bounds content, and serializes requests', async () => {
  const payloads = []; let active = 0, maximum = 0;
  const send = createDiscordSender({ getUrl: () => url, spacingMs: 0, fetchFn: async (_url, options) => {
    active++; maximum = Math.max(maximum, active); await Promise.resolve(); payloads.push({ ...options, body: JSON.parse(options.body) }); active--; return { ok: true, status: 204 };
  } });
  assert.deepEqual(await Promise.all([send('@everyone *hello* `code`'), send('second')]), [true, true]);
  assert.equal(maximum, 1);
  assert.deepEqual(payloads[0].body.allowed_mentions, { parse: [] });
  assert.match(payloads[0].body.content, /@\u200beveryone/);
  assert.match(payloads[0].body.content, /\\\*hello\\\*/);
  assert.equal(payloads[0].redirect, 'error');
  assert.ok(payloads[0].body.content.length <= 1800);
});

test('Discord sender reports network and HTTP errors without exposing URL', async () => {
  const logs = [];
  const send = createDiscordSender({ getUrl: () => url, spacingMs: 0, logger: { warn: (x) => logs.push(x) }, fetchFn: async () => ({ ok: false, status: 429 }) });
  assert.equal(await send('test'), false);
  assert.equal(send.status().state, 'error');
  assert.ok(logs.every((x) => !x.includes(url)));
  assert.match(logs[0], /429/);
});
