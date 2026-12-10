import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createDiscordBot, DISCORD_BOT_COMMANDS, normalizeDiscordRoles, verifyDiscordRequest } from '../src/discord-bot.js';

function signed(body, now = Date.now()) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
  const timestamp = String(Math.floor(now / 1000));
  const signature = crypto.sign(null, Buffer.concat([Buffer.from(timestamp), body]), privateKey).toString('hex');
  return { publicHex, timestamp, signature };
}

test('Discord interaction signatures validate the exact raw request body and freshness', () => {
  const now = Date.now(), body = Buffer.from('{"type":1}'), headers = signed(body, now);
  const req = { ...headers, body, now };
  assert.equal(verifyDiscordRequest({ publicKey: req.publicHex, signature: req.signature, timestamp: req.timestamp, body, now }), true);
  assert.equal(verifyDiscordRequest({ publicKey: req.publicHex, signature: req.signature, timestamp: req.timestamp, body: Buffer.from('{"type":2}'), now }), false);
  assert.equal(verifyDiscordRequest({ publicKey: req.publicHex, signature: req.signature, timestamp: req.timestamp, body, now: now + 6 * 60_000 }), false);
});

test('Discord command registration list includes queries and guarded write commands', () => {
  assert.deepEqual(DISCORD_BOT_COMMANDS.map((c) => c.name), ['rust_status', 'rust_events', 'rust_devices', 'rust_chat', 'rust_switch']);
  assert.deepEqual(normalizeDiscordRoles({ rust_chat: ['123456789012345678', '123456789012345678'] }).rust_chat, ['123456789012345678']);
  assert.throws(() => normalizeDiscordRoles({ rust_switch: ['not-a-role'] }), /Invalid role IDs/);
});

test('Discord queries are guild scoped and writes require configured roles or Manage Server', async () => {
  const calls = [];
  const rust = {
    connected: true, s: { info: { name: 'Test Rust', players: 5, maxPlayers: 100 }, events: [{ text: '@everyone raid' }] },
    devices: [{ entityId: 77, type: 'switch', name: 'Gate', value: false, chat: true }],
    sendChat: (text) => calls.push(['chat', text]),
    setSwitch: async (entityId, value) => calls.push(['switch', entityId, value]),
  };
  const bot = createDiscordBot({ getConfig: () => ({ guildId: '12345', applicationId: '12345', commandRoles: { rust_chat: ['54321'], rust_switch: ['54321'] } }), rust, fetchFn: async () => ({ ok: true }) });
  const invoke = (name, options = [], extra = {}) => bot.execute({ guild_id: '12345', member: { roles: [], permissions: '0', user: { username: 'Tester' } }, data: { name, options }, ...extra });
  assert.match(await invoke('rust_status'), /5\/100 players/);
  assert.equal(await invoke('rust_events'), '• @\u200beveryone raid');
  assert.equal(await invoke('rust_chat', [{ name: 'message', value: 'hello' }]), 'You are not allowed to use this command.');
  assert.equal(await invoke('rust_switch', [{ name: 'device', value: 'Gate' }, { name: 'action', value: 'on' }]), 'You are not allowed to use this command.');
  assert.equal(await invoke('rust_chat', [{ name: 'message', value: 'hello' }], { member: { roles: ['54321'], permissions: '0', user: { username: 'Tester' } } }), 'Message queued for Rust team chat.');
  assert.equal(await invoke('rust_switch', [{ name: 'device', value: 'Gate' }, { name: 'action', value: 'toggle' }], { member: { roles: ['54321'], permissions: '0', user: { username: 'Tester' } } }), 'Gate switched on.');
  assert.deepEqual(calls.map((x) => x[0]), ['chat', 'switch']);
  assert.equal(await bot.execute({ guild_id: '99999', member: { roles: [], permissions: '8' }, data: { name: 'rust_status' } }), 'You are not allowed to use this command.');
});

test('Discord channel commands require the configured guild and use explicit roles for writes', async () => {
  const calls = [];
  const rust = { connected: true, s: { info: { name: 'Test Rust', players: 2, maxPlayers: 50 }, events: [] }, devices: [], sendChat: (text) => calls.push(text) };
  const bot = createDiscordBot({ getConfig: () => ({ guildId: '12345', commandPrefix: '!', commandRoles: { rust_chat: ['54321'] } }), rust });
  const message = (content, roles = [], extra = {}) => ({ guild_id: '12345', channel_id: '67890', content, author: { username: 'Tester' }, member: { roles }, ...extra });
  assert.equal(await bot.handleTextMessage(message('!rust_status')), 'Test Rust — 2/50 players');
  assert.equal(await bot.handleTextMessage(message('!rust_status', [], { guild_id: '99999' })), null);
  assert.equal(await bot.handleTextMessage(message('!rust_status', [], { author: { username: 'Other', bot: true } })), null);
  assert.equal(await bot.handleTextMessage(message('!rust_chat hello team')), 'You are not allowed to use this command.');
  assert.equal(await bot.handleTextMessage(message('!rust_chat hello team', ['54321'])), 'Message queued for Rust team chat.');
  assert.deepEqual(calls, ['[Discord Tester] hello team']);
});

test('Discord alert messages use the configured channel and disable mentions', async () => {
  let sent;
  const bot = createDiscordBot({ getConfig: () => ({ botToken: 'secret', applicationId: '12345', guildId: '12345', alertChannelId: '54321' }), rust: {}, fetchFn: async (url, options) => { sent = { url, options, payload: JSON.parse(options.body) }; return { ok: true }; } });
  assert.equal(await bot.sendAlert('@everyone raid'), true);
  assert.equal(sent.url, 'https://discord.com/api/v10/channels/54321/messages');
  assert.deepEqual(sent.payload.allowed_mentions, { parse: [] });
  assert.match(sent.payload.content, /@\u200beveryone/);
  assert.equal(sent.options.redirect, 'error');
});
