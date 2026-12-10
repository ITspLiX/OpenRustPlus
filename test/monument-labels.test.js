import test from 'node:test';
import assert from 'node:assert/strict';
import { monumentLabelForToken } from '../public/monument-labels.js';

test('monument labels omit the generic Monument suffix', () => {
  assert.equal(monumentLabelForToken('missile_silo_monument_display_name'), 'Missile Silo');
  assert.equal(monumentLabelForToken('dome_monument_name'), 'Dome');
});

test('ordinary monument labels keep their useful names', () => {
  assert.equal(monumentLabelForToken('water_treatment_plant_display_name'), 'Water Treatment Plant');
  assert.equal(monumentLabelForToken('launchsite'), 'Launchsite');
});
