import test from 'node:test';
import assert from 'node:assert/strict';
import { updateShipKeys, shipControlsFromKeys } from '../public/ship-controls.js';
test('ship controls ignore typing, release held keys inside forms and cancel opposing input', () => {
  const keys = new Set();
  assert.equal(updateShipKeys(keys, 'w', true, true), false);
  assert.deepEqual(shipControlsFromKeys(keys), { throttle: 0, steering: 0 });
  updateShipKeys(keys, 'W', true); updateShipKeys(keys, 'd', true);
  assert.deepEqual(shipControlsFromKeys(keys), { throttle: 1, steering: 1 });
  updateShipKeys(keys, 's', true); assert.equal(shipControlsFromKeys(keys).throttle, 0);
  updateShipKeys(keys, 'w', false, true); assert.equal(shipControlsFromKeys(keys).throttle, -1);
  keys.clear(); assert.deepEqual(shipControlsFromKeys(keys), { throttle: 0, steering: 0 });
  assert.equal(updateShipKeys(keys, 'Shift', true), false);
});
