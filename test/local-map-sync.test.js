import test from 'node:test';
import assert from 'node:assert/strict';
import { findMatchingRustMap, findMatchingRustMapFiles, isMatchingRustMapFilename } from '../public/local-map-sync.js';

test('local Rust map matching accepts current hashed filenames and compares large seeds exactly', () => {
  const info = { mapSize: 4500, seed: '1790876619606' };
  assert.equal(isMatchingRustMapFilename('proceduralmap.4500.1790876619606.289_ae2be913b2_3214159651.map', info), true);
  assert.equal(isMatchingRustMapFilename('procedural__3750_VQjC2Vuua0GICVe8ee5a8w_2308958058.map', { mapSize: 3750, seed: '2308958058' }), true);
  assert.equal(isMatchingRustMapFilename('3500_8OMa5u5VT06yaqV_wPz7jA_1975170601.map', { mapSize: 3500, seed: '1975170601' }), true);
  assert.equal(isMatchingRustMapFilename('proceduralmap.4500.1790876619607.289_hash_3214159651.map', info), false);
  assert.equal(isMatchingRustMapFilename('proceduralmap.4000.1790876619606.289_hash_3214159651.map', info), false);
  assert.equal(isMatchingRustMapFilename('custommap.4500.1790876619606.289.map', info), false);
});

test('selected .map files are matched to the server before upload', async () => {
  const files = [
    { name: 'procedural__3750_map-id_2308958057.map', size: 2 },
    { name: 'procedural__3750_VQjC2Vuua0GICVe8ee5a8w_2308958058.map', size: 5 },
  ];
  const result = await findMatchingRustMapFiles(files, { mapSize: 3750, seed: '2308958058' });
  assert.equal(result.name, files[1].name);
  assert.equal(result.file, files[1]);
  await assert.rejects(findMatchingRustMapFiles(files, { mapSize: 3750, seed: '2308958059' }), /No selected Rust map matches/);
});

test('local Rust map finder selects the newest matching version', async () => {
  const files = new Map([
    ['proceduralmap.4500.1790876619606.288_hash_a.map', { kind: 'file', getFile: async () => ({ size: 10, version: 288 }) }],
    ['proceduralmap.4500.1790876619606.290_hash_b.map', { kind: 'file', getFile: async () => ({ size: 12, version: 290 }) }],
  ]);
  const result = await findMatchingRustMap({ async *entries() { yield* files.entries(); } }, { mapSize: 4500, seed: '1790876619606' });
  assert.equal(result.name, 'proceduralmap.4500.1790876619606.290_hash_b.map');
  assert.equal(result.file.version, 290);
  await assert.rejects(findMatchingRustMap({ async *entries() {} }, { mapSize: 4500, seed: '1790876619606' }), /No cached Rust map matches/);
});
