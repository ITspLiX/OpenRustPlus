import test from 'node:test';
import assert from 'node:assert/strict';
import { createMapSyncCodes } from '../src/map-sync-codes.js';

test('local map sync codes are short-lived, one-use and bound to the active server', () => {
  let now = 1000;
  const codes = createMapSyncCodes({ now: () => now, ttlMs: 5000, maxActive: 1 });
  const issued = codes.issue('admin', { serverId: 'server-1', mapSize: 3750, seed: 2308958058 });
  assert.match(issued.code, /^[A-Za-z0-9_-]{40,50}$/);
  assert.equal(issued.mapSize, 3750);
  assert.equal(issued.seed, '2308958058');
  assert.equal(codes.view(issued.code).serverId, 'server-1');
  assert.throws(() => codes.issue('admin', { serverId: 'server-1', mapSize: 3750, seed: 2308958058 }), /Too many/);
  assert.equal(codes.consume('wrong-code'), null);
  assert.equal(codes.reserve(issued.code).username, 'admin');
  assert.equal(codes.reserve(issued.code), null); // no concurrent duplicate upload
  assert.equal(codes.release(issued.code), true);
  assert.equal(codes.reserve(issued.code).username, 'admin');
  assert.equal(codes.consume(issued.code).username, 'admin');
  assert.equal(codes.consume(issued.code), null);
  const expired = codes.issue('admin', { serverId: 'server-2', mapSize: 3500, seed: '1975170601' });
  now += 5001;
  assert.equal(codes.view(expired.code), null);
  assert.equal(codes.size, 0);
});

test('map sync codes reject missing or malformed server identity', () => {
  const codes = createMapSyncCodes();
  assert.throws(() => codes.issue('admin', {}), /Connect a Rust server/);
  assert.throws(() => codes.issue('', { serverId: 'server-1', mapSize: 3500, seed: 123 }), /Connect a Rust server/);
  assert.throws(() => codes.issue('admin', { serverId: 'server-1', mapSize: 3500, seed: '1e10' }), /Connect a Rust server/);
});
