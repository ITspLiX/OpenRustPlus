import test from 'node:test';
import assert from 'node:assert/strict';
import { measureRoute } from '../public/map-measurement.js';
import { monumentCalloutLayoutForToken, monumentCalloutWorldPosition, nearestMonumentPrefab, shouldShowMonumentCallouts } from '../public/map-callouts.js';
import { mergePreferences } from '../src/preferences.js';
import { processMapFile } from '../src/map-processing.js';

test('ruler measures metres and compass bearing in Rust coordinates', () => {
  assert.deepEqual(measureRoute({ x: 10, y: 10 }, { x: 10, y: 110 }), { distance: 100, bearing: 0 });
  assert.deepEqual(measureRoute({ x: 0, y: 0 }, { x: 300, y: 400 }), { distance: 500, bearing: 36.86989764584405 });
  assert.equal(measureRoute({ x: 0, y: 0 }, { x: -1, y: 0 }).bearing, 270);
  assert.equal(measureRoute(null, { x: 1, y: 2 }), null);
});

test('reference callouts match token variants and rotate with the monument', () => {
  const layout = monumentCalloutLayoutForToken('train_yard_1_display_name');
  assert.ok(layout);
  assert.equal(monumentCalloutLayoutForToken('harbor_small_display_name'), null);
  assert.equal(monumentCalloutLayoutForToken('random_monument'), null);
  const site = { x: 100, y: 200 }, entry = { width: 100, aspect: 1 };
  assert.deepEqual(monumentCalloutWorldPosition(site, entry, { x: .5, y: .5 }, 155), site);
  const rotated = monumentCalloutWorldPosition(site, entry, { x: 1, y: .5 }, 90);
  assert.ok(Math.abs(rotated.x - 100) < 1e-8); assert.equal(rotated.y, 150);
  assert.equal(nearestMonumentPrefab(site, [{ x: 500, y: 200, rotation: 10 }]), null);
  assert.equal(shouldShowMonumentCallouts(9.9), false);
  assert.equal(shouldShowMonumentCallouts(10), true);
});

test('new themes save through authenticated preference validation', () => {
  for (const theme of ['bumbar', 'nordlicht', 'fieldnotes']) assert.equal(mergePreferences({ theme }).theme, theme);
  assert.throws(() => mergePreferences({ theme: 'unknown' }));
});

test('map worker rejects corrupt input and releases its single-job lock', async () => {
  await assert.rejects(processMapFile(Buffer.from('not-a-map'), 3750), /Map file could not be read/);
  await assert.rejects(processMapFile(Buffer.from('not-a-map'), 3750), /Map file could not be read/);
});
