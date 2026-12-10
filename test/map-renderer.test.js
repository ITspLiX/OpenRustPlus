import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMapImage, renderMapRows } from '../src/map-renderer.js';

function tinyWorld() {
  const terrain = Buffer.alloc(3 * 3 * 2);
  for (let i = 0; i < 9; i++) terrain.writeUInt16LE(0x3c00, i * 2); // half-float 1.0
  const biome = Buffer.alloc(5 * 4); biome.fill(255, 4, 8); // temperate
  const splat = Buffer.alloc(8 * 4); splat.fill(255, 0, 4);
  return { layers: { height: terrain, biome, splat, alpha: Buffer.alloc(4, 255) } };
}

function orientedWorld() {
  const terrain = Buffer.alloc(5 * 5 * 2);
  for (let i = 0; i < 25; i++) terrain.writeUInt16LE(0x3c00, i * 2);
  const biome = Buffer.alloc(5 * 16); biome.fill(255, 16, 32); // temperate
  const splat = Buffer.alloc(8 * 16); splat.fill(255, 0, 16); // dirt
  const topology = Buffer.alloc(2 * 2 * 4);
  topology.writeUInt32LE(1 << 14, 2 * 4); // only the northern source row is river
  topology.writeUInt32LE((1 << 14) | (1 << 7), 0); // ocean takes over where the river reaches the sea
  topology.writeUInt32LE(1 << 16, 3 * 4); // inland lake is separate topology from ocean
  return { layers: { height: terrain, biome, splat, alpha: Buffer.alloc(16, 255), topology } };
}

test('server map renderer emits opaque RGBA PNG at the terrain raster size', () => {
  const image = renderMapImage(tinyWorld(), { maxDimension: 2 });
  assert.equal(image.mime, 'image/png');
  assert.deepEqual([...image.bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(image.bytes.readUInt32BE(16), 2);
  assert.equal(image.bytes.readUInt32BE(20), 2);
  assert.equal(image.bytes[25], 6); // RGBA
});

test('row renderer preserves full-map row geometry when rendering a row band', () => {
  const full = renderMapRows(tinyWorld(), { maxDimension: 2 });
  const band = renderMapRows(tinyWorld(), { maxDimension: 2, startY: 1, endY: 2 });
  assert.equal(band.width, full.width);
  assert.equal(band.height, full.height);
  assert.equal(band.data.length, full.data.length / 2);
  assert.deepEqual(band.data, full.data.subarray(full.data.length / 2));
});

test('rendered terrain is north-up and rivers blend into the ocean at their mouths', () => {
  const { data, width } = renderMapRows(orientedWorld(), { maxDimension: 4 });
  const pixel = (x, y) => [...data.subarray(y * (width * 4 + 1) + 1 + x * 4, y * (width * 4 + 1) + 5 + x * 4)];
  const river = pixel(0, 0), lake = pixel(width - 1, 0), sea = pixel(0, width - 1), land = pixel(width - 1, width - 1);
  assert.ok(river[2] > river[0], 'northwest river remains blue even where the ocean mask overlaps');
  assert.ok(lake[2] > lake[0], 'northeast lake remains water');
  assert.ok(sea[0] < river[0], 'ocean at the southern mouth is darker than the inland river');
  assert.ok(land[0] > land[2], 'southeast land stays land, detecting a flipped raster');
  assert.equal(river[3], 255);
});

test('server map renderer rejects incomplete texture layers', () => {
  assert.throws(() => renderMapImage({ layers: {} }), /missing terrain, biome, splat, or alpha data/i);
});
