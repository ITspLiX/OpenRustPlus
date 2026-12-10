import test from 'node:test';
import assert from 'node:assert/strict';
import { CARGO_DOCK_MS, OIL_RIG_CRATE_MS, harborName, updateCargoDock, updateOilRigTimers } from '../src/cargo-tracker.js';

const map = { monuments: [
  { token: 'harbor_display_name', x: 1000, y: 1200 },
  { token: 'airfield_display_name', x: 2200, y: 2200 },
] };

test('cargo dock countdown starts after two polls near a harbor and ends on departure', () => {
  const start = 1_000_000;
  const ship = [{ type: 'cargo', x: 1010, y: 1210 }];
  let state = updateCargoDock(ship, map, {}, start);
  assert.equal(state.active, null, 'one proximity sample must not mark a passing ship as docked');
  state = updateCargoDock(ship, map, state, start + 3000);
  assert.equal(state.active.name, 'Harbor');
  assert.equal(state.active.arrivedAt, start);
  assert.equal(CARGO_DOCK_MS, 600_000);
  state = updateCargoDock([{ type: 'cargo', x: 1500, y: 1500 }], map, state, start + 120_000);
  assert.equal(state.active, null);
  assert.equal(state.byHarbor.harbor_display_name.remainingMs, 480_000);
  assert.equal(state.byHarbor.harbor_display_name.departedAt, start + 120_000);
});

test('harbor labels are normalized and missing ship or harbor data does not start a timer', () => {
  assert.equal(harborName('harbor_2_display_name'), 'Harbor 2');
  assert.equal(updateCargoDock([], map, {}, 10).active, null);
  assert.equal(updateCargoDock([{ type: 'cargo', x: 1000, y: 1200 }], { monuments: [] }, {}, 10).active, null);
});

test('Chinook arrival near each oil rig starts one 15-minute locked-crate timer', () => {
  const map = { monuments: [{ token: 'oil_rig_small', x: 500, y: 600 }, { token: 'oil_rig_large', x: 3000, y: 3000 }] };
  const ch47 = [{ id: 42, type: 'ch47', x: 510, y: 610 }];
  const first = updateOilRigTimers(ch47, map, {}, 5000);
  assert.equal(first.timers.oil_rig_small.startedAt, 5000);
  assert.equal(OIL_RIG_CRATE_MS, 900_000);
  const sameMarker = updateOilRigTimers(ch47, map, first, 8000);
  assert.equal(sameMarker.timers.oil_rig_small.startedAt, 5000, 'repeated polls must not reset the timer');
  const newEvent = updateOilRigTimers([{ id: 43, type: 'ch47', x: 510, y: 610 }], map, sameMarker, 9000);
  assert.equal(newEvent.timers.oil_rig_small.startedAt, 9000);
  assert.equal(Object.keys(newEvent.timers).length, 1, 'distant oil rigs do not get a timer');
});
