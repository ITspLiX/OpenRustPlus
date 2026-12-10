import test from 'node:test';
import assert from 'node:assert/strict';
import { originalMonumentAnchors, originalAnchorWorldPosition } from '../public/monument-anchors.js';
import { ORIGINAL_MONUMENT_DATA } from '../public/monument-anchor-data.js';
test('every original monument catalogue entry resolves only its own prefab', () => {
  for (const entry of ORIGINAL_MONUMENT_DATA) {
    const site = { token: entry.tokenPrefixes[0], x: 900, y: 1200 };
    const prefab = { id: entry.prefabId, x: 900, y: 1200, rotation: 238 };
    const found = originalMonumentAnchors(site, [prefab]);
    assert.ok(found && found.points.length);
    assert.equal(new Set(found.points.map((point) => point.key)).size, found.points.length, 'same-named cranes/turbines retain separate calibration identities');
    for (const point of found.points) {
      assert.ok(point.sourceObject && [point.localX, point.localZ].every(Number.isFinite));
      const world = originalAnchorWorldPosition(prefab, point);
      assert.ok([world.x, world.y].every(Number.isFinite));
    }
    assert.equal(originalMonumentAnchors(site, [{ ...prefab, id: -1 }]), null);
  }
});
test('original anchors require the matching prefab identity and map location', () => {
  const site = { token: 'train_yard_display_name', x: 1749.523681640625, y: 3141.60888671875 };
  const prefab = { id: 4273840478, x: 1749.523666381836, y: 3141.6087646484375, rotation: 311.5323486328125 };
  const result = originalMonumentAnchors(site, [prefab]);
  assert.ok(result.points.length >= 3);
  assert.equal(originalMonumentAnchors(site, [{ ...prefab, id: 1 }]), null);
  assert.equal(originalMonumentAnchors(site, [{ ...prefab, x: 1800 }]), null);
  assert.equal(originalMonumentAnchors({ ...site, token: 'launchsite' }, [prefab]), null);
  const tower = originalAnchorWorldPosition(prefab, result.points[0]);
  assert.ok(Math.abs(Math.hypot(tower.x - prefab.x, tower.y - prefab.y) - Math.hypot(-41.375, -38.75)) < 1e-8);
});
test('prefab yaw rotates actual local coordinates without a guide-image offset', () => {
  const point = { localX: 10, localZ: 20 };
  const result = originalAnchorWorldPosition({ x: 100, y: 200, rotation: 90 }, point);
  assert.equal(result.x, 120); assert.equal(result.y, 190);
  assert.equal(originalAnchorWorldPosition(null, point), null);
});
