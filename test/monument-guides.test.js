import test from 'node:test';
import assert from 'node:assert/strict';
import { monumentGuideFor, monumentWikiUrl } from '../public/monument-guides.js';

test('monument label tokens resolve to a card, fuse, and source quick guide', () => {
  const launch = monumentGuideFor('launch_site_display_name');
  assert.deepEqual(launch.keycards, ['Green', 'Red']);
  assert.equal(launch.fuses, 2);
  assert.match(launch.source, /rusthelp\.com\/monument\/launch-site$/);
  const trainYard = monumentGuideFor('train_yard_display_name');
  assert.deepEqual(trainYard.keycards, ['Blue']);
  assert.equal(trainYard.fuses, null);
  assert.equal(trainYard.source, 'https://eip.gg/rust/guides/train-yard-monument/');
  assert.match(trainYard.note, /separate route.*Green Keycard and a Fuse/i);
  assert.equal(monumentGuideFor('water_treatment_plant_display_name').fuses, 1);
  assert.equal(monumentGuideFor('oil_rig_large_display_name').fuses, null);
  assert.equal(monumentGuideFor('sewer_branch_display_name').fuses, null);
  assert.deepEqual(monumentGuideFor('sewer_branch_display_name').keycards, []);
});

test('EIP source links are connected to all supplied monument callouts', () => {
  const cases = [
    ['power_plant_display_name', 'power-plant-monument'],
    ['water_treatment_plant_display_name', 'water-treatment-plant-monument-guide'],
    ['dome_display_name', 'dome-monument'],
    ['satellite_dish_display_name', 'satellite-dish-monument'],
    ['sewer_branch_display_name', 'sewer-branch-monument-guide'],
    ['arctic_research_base_display_name', 'arctic-research-base-monument'],
    ['military_tunnels_display_name', 'military-tunnels-monument'],
    ['large_oil_rig_display_name', 'large-oil-rig-monument'],
    ['harbor_display_name', 'large-harbor-monument'],
    ['junkyard_display_name', 'junkyard-monument'],
    ['giant_excavator_display_name', 'giant-excavator-monument'],
    ['abandoned_military_base_display_name', 'abandoned-military-base-monument'],
  ];
  for (const [token, slug] of cases) {
    const guide = monumentGuideFor(token);
    assert.ok(guide, `${token} should open an in-app guide`);
    assert.equal(guide.source, `https://eip.gg/rust/guides/${slug}/`);
    assert.equal(guide.sourceName, 'EIP Gaming Guide');
  }
  assert.equal(monumentWikiUrl('unlisted_monument_display_name'), 'https://eip.gg/rust/?type=guides');
});

test('unknown monuments are not assigned guessed puzzle requirements', () => {
  assert.equal(monumentGuideFor('unknown_monument_display_name'), null);
});
