import test from 'node:test';
import assert from 'node:assert/strict';
import { fitIsometricCamera, pieceFootprint, pieceFootprintVertices, pieceIsPlatform, pieceIsWall, pieceWallHeight, projectIsometric, rotateGrid, unprojectIsometric } from '../public/base-geometry.js';

test('isometric projection round-trips grid coordinates at every camera angle and floor', () => {
  for (let yaw = 0; yaw < 4; yaw++) {
    for (const level of [-2, 0, 1, 4]) {
      const camera = { unit: 31, yaw, centerX: 487, centerY: 263 };
      for (const [x, y] of [[0, 0], [3, -5], [-12, 8]]) {
        const screen = projectIsometric(x, y, level, camera);
        const grid = unprojectIsometric(screen.x, screen.y, level, camera);
        assert.ok(Math.abs(grid.x - x) < 1e-9);
        assert.ok(Math.abs(grid.y - y) < 1e-9);
      }
    }
  }
});

test('isometric camera auto-fits and centers a multi-floor plan from every direction', () => {
  const pieces = [{ x: -3, y: -3, level: 0 }, { x: 3, y: 3, level: 2 }];
  for (let yaw = 0; yaw < 4; yaw++) {
    const camera = fitIsometricCamera(400, 600, pieces, { yaw, offsetX: 8, offsetY: -5 });
    const center = projectIsometric(0, 0, 1, camera);
    assert.ok(Math.abs(center.x - 208) < 1e-9);
    assert.ok(Math.abs(center.y - 295) < 1e-9);
    assert.ok(camera.unit > 4);
  }
});

test('camera and piece rotations normalize quarter turns', () => {
  assert.deepEqual(rotateGrid(2, 3, 1), { x: -3, y: 2 });
  assert.deepEqual(rotateGrid(2, 3, -1), { x: 3, y: -2 });
  assert.deepEqual(rotateGrid(2, 3, 5), { x: -3, y: 2 });
});

test('builder geometry classifies platforms, walls and footprint sizes', () => {
  assert.equal(pieceIsPlatform('foundation'), true);
  assert.equal(pieceIsPlatform('triangle-floor'), true);
  assert.equal(pieceIsPlatform('wall'), false);
  assert.equal(pieceIsWall('window'), true);
  assert.equal(pieceIsWall('tool-cupboard'), false);
  assert.equal(pieceWallHeight('low-wall'), 0.34);
  assert.equal(pieceWallHeight('half-wall'), 0.56);
  assert.equal(pieceWallHeight('wall'), 1);
  assert.equal(pieceFootprint('triangle-roof'), 'triangle');
  assert.equal(pieceFootprint('foundation'), 'square');
});

test('triangle footprints rotate as complementary halves and use the shared renderer geometry', () => {
  const lower = pieceFootprintVertices('triangle-foundation');
  const upper = pieceFootprintVertices('triangle-floor', 2);
  assert.deepEqual(lower, [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]);
  assert.deepEqual(upper, [[0.5, -0.5], [-0.5, -0.5], [-0.5, 0.5]]);
});
