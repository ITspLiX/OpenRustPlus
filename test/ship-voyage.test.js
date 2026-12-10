import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceVoyage } from '../public/ship-voyage.js';
test('course preview integrates speed and heading while bounding background-tab time jumps', () => {
  const origin = { x: 0, y: 0 };
  assert.deepEqual(advanceVoyage(origin, { speed: 4, heading: 0 }, .25), { x: 1, y: 0 });
  const north = advanceVoyage(origin, { speed: 4, heading: 90 }, .25);
  assert.ok(Math.abs(north.x) < 1e-9); assert.equal(north.y, 1);
  assert.deepEqual(advanceVoyage(origin, { speed: 4, heading: 0 }, 100), { x: 1, y: 0 });
  assert.deepEqual(advanceVoyage(origin, { speed: NaN, heading: 0 }, .25), origin);
  assert.deepEqual(advanceVoyage(origin, { speed: 0, heading: 0 }, .25), origin);
});
