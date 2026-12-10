import test from 'node:test';
import assert from 'node:assert/strict';
import { OCEAN_PADDING_GRIDS, RUST_GRID_SIZE, expandedMapGeometry, gridLabelWorldPosition, mapViewportRects } from '../public/map-viewport.js';

test('grid labels anchor inside the upper-left corner of their cell', () => {
  const position = gridLabelWorldPosition(18, 6, 3750);
  assert.deepEqual(position, {
    x: 18 * RUST_GRID_SIZE + RUST_GRID_SIZE * 0.12,
    y: 3750 - 6 * RUST_GRID_SIZE - RUST_GRID_SIZE * 0.12,
  });
  assert.equal(gridLabelWorldPosition(-1, 0, 3750), null);
});

test('map view keeps four grid cells of available ocean around the grid', () => {
  const { grid, view } = mapViewportRects({ width: 1200, height: 1200, oceanMargin: 100, mapSize: 3000 });
  const padding = Math.min(100, OCEAN_PADDING_GRIDS * RUST_GRID_SIZE * 1000 / 3000);
  assert.equal(view.x, 100 - padding);
  assert.equal(view.y, 100 - padding);
  assert.equal(view.w, 1000 + 2 * padding);
  assert.equal(view.h, 1000 + 2 * padding);
  assert.equal(grid.x, 100);
});

test('map view clamps ocean padding to the image and handles maps without ocean margin', () => {
  const limited = mapViewportRects({ width: 1200, height: 1200, oceanMargin: 20, mapSize: 3000 }).view;
  assert.equal(limited.x, 0); assert.equal(limited.y, 0); assert.equal(limited.w, 1200); assert.equal(limited.h, 1200);
  const noMargin = mapViewportRects({ width: 1200, height: 1200, oceanMargin: 0, mapSize: 3000 }).view;
  assert.deepEqual(noMargin, { x: 0, y: 0, w: 1200, h: 1200 });
});

test('expanded map adds four blue ocean grids while preserving the playable image rectangle', () => {
  const source = { width: 2875, height: 2875, oceanMargin: 0, mapSize: 4500 };
  const expanded = expandedMapGeometry(source);
  const pad = Math.ceil(OCEAN_PADDING_GRIDS * RUST_GRID_SIZE * source.width / source.mapSize);
  assert.equal(expanded.padX, pad);
  assert.equal(expanded.padY, pad);
  assert.equal(expanded.width, source.width + pad * 2);
  assert.equal(expanded.height, source.height + pad * 2);
  assert.equal(expanded.width - 2 * expanded.oceanMargin, source.width);
  assert.equal(expanded.height - 2 * expanded.oceanMargin, source.height);
});
