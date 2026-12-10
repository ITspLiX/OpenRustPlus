import test from 'node:test';
import assert from 'node:assert/strict';
import { computeResources } from '../src/mapfile.js';
function terrain() {
  const topology = Buffer.alloc(16); for (let i = 0; i < 4; i++) topology.writeUInt32LE(1, i * 4);
  return { size: 3500, layers: { topology, alpha: Buffer.alloc(1), splat: Buffer.from([255,0,0,0,0,0,0,0]), biome: Buffer.from([0,255,0,0,0]) } };
}
test('animal suitability samples biome coordinates independently of topology resolution', () => {
  const world = terrain(), result = computeResources(world, 2);
  assert.deepEqual([...result.cats.bear], [255,255,255,255]);
  world.layers.biome = Buffer.from([255,0,0,0,0]);
  assert.equal(computeResources(world, 2).cats.bear, undefined);
});
test('farming raster rejects truncated topology, empty channels and unsafe output sizes', () => {
  const world = terrain();
  assert.throws(() => computeResources(world, 100000), /resolution/);
  world.layers.topology = Buffer.alloc(15);
  assert.throws(() => computeResources(world, 2), /topology/);
  const empty = terrain(); empty.layers.biome = Buffer.alloc(0);
  assert.throws(() => computeResources(empty, 2), /Kanalanzahl/);
});
