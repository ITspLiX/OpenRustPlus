import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createChatMaster } from '../src/chat-master.js';

function redisFactory(store, clock) {
  return () => {
    const client = new EventEmitter();
    client.isOpen = false; client.isReady = false;
    client.connect = async () => { client.isOpen = true; client.isReady = true; client.emit('ready'); };
    client.get = async (key) => { const row = store.get(key); if (row && row.expiresAt <= clock.now) store.delete(key); return store.get(key)?.value || null; };
    client.set = async (key, value, options = {}) => {
      await client.get(key);
      if (options.NX && store.has(key)) return null;
      store.set(key, { value, expiresAt: clock.now + Number(options.expiration?.value || options.PX || 0) }); return 'OK';
    };
    client.eval = async (script, { keys, arguments: args }) => {
      const row = store.get(keys[0]); if (!row || row.value !== args[0]) return 0;
      if (script.includes('pexpire')) { row.expiresAt = clock.now + Number(args[1]); return 1; }
      store.delete(keys[0]); return 1;
    };
    client.quit = async () => { client.isOpen = false; client.isReady = false; };
    return client;
  };
}

test('single-instance mode remains the local chat master without Redis', async () => {
  const master = createChatMaster({ instanceId: 'local-node' });
  await master.start();
  assert.equal(master.isMaster(), true);
  assert.deepEqual(master.status(), { mode: 'standalone', state: 'standalone', isMaster: true, instanceId: 'local-node', owner: 'local-node', leaseMs: null });
  await master.stop();
});

test('Redis lease permits one master and hands off after the current master releases', async () => {
  const store = new Map(), clock = { now: 1000 }, clientFactory = redisFactory(store, clock);
  let eligibleA = true;
  const a = createChatMaster({ redisUrl: 'redis://test', clusterId: 'clan-a', instanceId: 'node-a', isEligible: () => eligibleA, clientFactory, now: () => clock.now, leaseMs: 9000, renewMs: 3000, logger: { warn() {} } });
  const b = createChatMaster({ redisUrl: 'redis://test', clusterId: 'clan-a', instanceId: 'node-b', clientFactory, now: () => clock.now, leaseMs: 9000, renewMs: 3000, logger: { warn() {} } });
  await a.start(); await b.start();
  assert.equal(a.status().state, 'master'); assert.equal(b.status().state, 'standby'); assert.equal(b.status().owner, 'node-a');
  eligibleA = false; await a.tick(); await b.tick();
  assert.equal(a.isMaster(), false); assert.equal(b.status().state, 'master'); assert.equal(b.status().owner, 'node-b');
  await a.stop(); await b.stop();
});

test('Redis leases expire and a disconnected instance fails closed', async () => {
  const store = new Map(), clock = { now: 10_000 }, clientFactory = redisFactory(store, clock);
  const a = createChatMaster({ redisUrl: 'redis://test', clusterId: 'clan-b', instanceId: 'old-node', clientFactory, now: () => clock.now, leaseMs: 5000, renewMs: 3000, logger: { warn() {} } });
  const b = createChatMaster({ redisUrl: 'redis://test', clusterId: 'clan-b', instanceId: 'new-node', clientFactory, now: () => clock.now, leaseMs: 5000, renewMs: 3000, logger: { warn() {} } });
  await a.start(); await b.start(); assert.equal(a.isMaster(), true); assert.equal(b.isMaster(), false);
  clock.now += 5001; assert.equal(a.isMaster(), false); await b.tick(); assert.equal(b.isMaster(), true);
  await a.stop(); await b.stop();
});
