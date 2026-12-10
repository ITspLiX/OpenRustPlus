import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBaseAvatar } from '../src/base-presence.js';

test('base avatar movement is bounded and normalized for shared presence', () => {
  assert.deepEqual(normalizeBaseAvatar({ x: 1.234, y: -2.345, level: 2, facing: -90 }), { x: 1.23, y: -2.35, level: 2, facing: 270 });
  assert.deepEqual(normalizeBaseAvatar({ x: 500, y: -500, level: 80, facing: 721 }), { x: 24, y: -24, level: 8, facing: 1 });
});

test('base avatar rejects missing coordinates, non-finite positions, and fractional floors', () => {
  assert.equal(normalizeBaseAvatar({ x: 1, level: 0 }), null);
  assert.equal(normalizeBaseAvatar({ x: Infinity, y: 0, level: 0 }), null);
  assert.equal(normalizeBaseAvatar({ x: 0, y: 0, level: 1.2 }), null);
});
