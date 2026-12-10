import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMapFilename, resourcesMatchServer } from '../src/map-identity.js';
test('farming map identity rejects same-sized maps from another seed and invalidates saved rasters', () => {
  const info = { mapSize: 3500, seed: 123 };
  assert.equal(validateMapFilename('proceduralmap.3500.123.999.map', info).filenameChecked, true);
  assert.deepEqual(validateMapFilename('procedural__3500_80Ma5u5VT06yaqV_Wpz7jA_123.map', info), { filenameChecked: true, filenameVersion: null, filenameFormat: 'current' });
  assert.deepEqual(validateMapFilename('3500_80Ma5u5VT06yaqV_Wpz7jA_123.map', info), { filenameChecked: true, filenameVersion: null, filenameFormat: 'cache' });
  assert.deepEqual(validateMapFilename('BekerMelkBowaimtraining-RTGUKN-Noob0.103_123.map', info), { filenameChecked: true, filenameVersion: null, filenameFormat: 'custom-cache' });
  assert.throws(() => validateMapFilename('proceduralmap.3500.456.999.map', info), /does not match/);
  assert.throws(() => validateMapFilename('procedural__4000_80Ma5u5VT06yaqVwPz7jA_123.map', info), /does not match/);
  assert.throws(() => validateMapFilename('procedural__3500_80Ma5u5VT06yaqVwPz7jA_456.map', info), /does not match/);
  assert.deepEqual(validateMapFilename('procedural__3500_80Ma5u5VT06yaqVwPz7jA_456.map', info, { allowSeedMismatch: true }), {
    filenameChecked: true, filenameVersion: null, filenameFormat: 'current', filenameSeed: '456', filenameSeedMatches: false,
  });
  assert.throws(() => validateMapFilename('procedural__4000_80Ma5u5VT06yaqVwPz7jA_456.map', info, { allowSeedMismatch: true }), /does not match/);
  assert.equal(validateMapFilename('custom.map', info).filenameChecked, false);
  assert.equal(resourcesMatchServer({ size: 3500, meta: { boundSeed: 123 } }, info), true);
  assert.equal(resourcesMatchServer({ size: 3500, meta: { boundSeed: 456 } }, info), false);
  assert.equal(resourcesMatchServer({ size: 3500, meta: { seed: 456 } }, info), false);
  assert.equal(resourcesMatchServer({ size: 4000 }, info), false);
});
