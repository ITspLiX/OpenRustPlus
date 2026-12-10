import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createDiscordGateway } from '../src/discord-gateway.js';

class FakeSocket extends EventEmitter {
  static OPEN = 1;
  static instances = [];
  constructor(url) {
    super(); this.url = url; this.readyState = 0; this.sent = []; FakeSocket.instances.push(this);
    queueMicrotask(() => { this.readyState = 1; this.emit('open'); this.receive({ op: 10, d: { heartbeat_interval: 100_000 } }); });
  }
  send(raw) { this.sent.push(JSON.parse(raw)); }
  receive(packet) { this.emit('message', Buffer.from(JSON.stringify(packet))); }
  close(code = 1000) { this.readyState = 3; queueMicrotask(() => this.emit('close', code)); }
}

test('Discord Gateway requests message content, connects, and stops cleanly', async () => {
  FakeSocket.instances = [];
  const gateway = createDiscordGateway({ getConfig: () => ({ botToken: 'test-token', guildId: '12345' }), bot: {}, WebSocketImpl: FakeSocket });
  gateway.start();
  await new Promise((resolve) => setImmediate(resolve));
  const socket = FakeSocket.instances[0];
  const identify = socket.sent.find((message) => message.op === 2);
  assert.ok(identify);
  assert.equal((identify.d.intents & (1 << 15)) !== 0, true);
  socket.receive({ op: 0, s: 1, t: 'READY', d: { session_id: 'session', resume_gateway_url: 'wss://gateway.discord.gg' } });
  assert.equal(gateway.getStatus().state, 'connected');
  gateway.stop();
  assert.equal(gateway.getStatus().state, 'stopped');
});

test('Discord Gateway remains idle until a bot token and guild are configured', () => {
  const gateway = createDiscordGateway({ getConfig: () => ({}), bot: {}, WebSocketImpl: FakeSocket });
  gateway.start();
  assert.equal(gateway.getStatus().state, 'not_configured');
  gateway.stop();
});
