import test from 'node:test';
import assert from 'node:assert/strict';
import { MapJob } from '../src/mapjob.js';
test('farming map sync does not pretend RustMaps can download the game .map file', async () => {
  const rust = { server: { ip: 'server-a', port: 28082 }, s: { status: 'connected', info: { map: 'Procedural Map', mapSize: 3500, seed: 123 } } };
  const job = new MapJob({ rust, settings: { data: { rustmapsApiKey: 'test-key' } }, app: {} });
  let resourceEvents = 0;
  job.on('resources', () => resourceEvents++);
  await job.maybeAuto();
  assert.equal(job.job.state, 'idle');
  await job.run(true);
  assert.equal(job.running, false);
  assert.equal(resourceEvents, 0);
  assert.match(job.job.message, /RustMaps does not provide vanilla \.map files/);
  assert.match(job.job.message, /sync the file cached by your Rust game/);
});
