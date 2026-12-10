import test from 'node:test';
import assert from 'node:assert/strict';
import { applyShipPlanOperation, emptyShipPlan, shipPlanIssues, simulateShip, validateShipPlan } from '../src/ship-plan.js';

const place = (plan, type, x, y, extra = {}) => applyShipPlanOperation(plan, { type: 'place', piece: { type, x, y, ...extra } }, 'captain');

test('ship planner requires one connected hull before fittings', () => {
  let plan = emptyShipPlan();
  plan = place(plan, 'hull-bow', 0, 0).plan;
  plan = place(plan, 'engine', 1, 0).plan;
  assert.equal(plan.pieces.at(-1).type, 'engine');
  plan = place(plan, 'hull-mid', 1, 0).plan;
  assert.equal(shipPlanIssues(plan.pieces).length, 0);
  assert.throws(() => place(plan, 'hull-stern', 4, 4), /connected hull/);
});

test('ship planner enforces wheel, sail, engine, anchor, and grid limits', () => {
  let plan = place(emptyShipPlan(), 'hull-bow', 0, 0).plan;
  plan = place(plan, 'wheel', 0, 1).plan;
  assert.throws(() => place(plan, 'wheel', 1, 1), /only one steering wheel/);
  for (let i = 0; i < 10; i++) plan = place(plan, 'sail', -5 + i, 1).plan;
  assert.throws(() => place(plan, 'sail', 5, 1), /at most 10 sails/);
  for (let i = 0; i < 5; i++) plan = place(plan, 'engine', -2 + i, 2).plan;
  assert.throws(() => place(plan, 'engine', 4, 2), /at most 5 small engines/);
  plan = place(plan, 'anchor', 0, 3).plan;
  assert.throws(() => place(plan, 'anchor', 1, 3), /only one anchor/);
  assert.throws(() => place(plan, 'deck', 7, 0), /grid position/);
});

test('ship plan edits are reversible and simulation responds to the wheel', () => {
  let plan = place(emptyShipPlan(), 'hull-bow', 0, 0).plan;
  plan = place(plan, 'hull-mid', 1, 0).plan;
  plan = place(plan, 'engine', 0, 1).plan;
  const forward = simulateShip(plan, { throttle: 1 });
  const reverse = simulateShip(plan, { throttle: -1 });
  assert.equal(forward.estimate, true);
  assert.ok(forward.speed > 0);
  assert.equal((reverse.heading + 360) % 360, (forward.heading + 180) % 360);
  const last = plan.pieces.at(-1);
  const removed = applyShipPlanOperation(plan, { type: 'remove', id: last.id });
  const restored = applyShipPlanOperation(removed.plan, removed.inverse);
  assert.equal(restored.plan.pieces.at(-1).id, last.id);
});

test('ship plan import validates the full hull and fitting constraints', () => {
  const plan = place(place(emptyShipPlan(), 'hull-bow', 0, 0).plan, 'hull-mid', 1, 0).plan;
  assert.deepEqual(validateShipPlan(plan).pieces, plan.pieces);
  assert.throws(() => validateShipPlan({ pieces: [{ ...plan.pieces[0], id: 'duplicate' }, { ...plan.pieces[1], id: 'duplicate' }] }), /duplicate/);
  assert.throws(() => validateShipPlan({ pieces: [{ ...plan.pieces[0] }, { ...plan.pieces[1], x: 5, y: 5 }] }), /connected hull/);
  assert.deepEqual(validateShipPlan(emptyShipPlan()).pieces, []);
});
test('ship simulation requires fitted anchor and wheel and keeps malformed inputs finite', () => {
  let plan = place(emptyShipPlan(), 'hull-bow', 0, 0).plan;
  plan = place(plan, 'engine', 0, 1).plan;
  const noAnchor = simulateShip(plan, { anchorDropped: true, throttle: 1, steering: 1 });
  assert.ok(noAnchor.speed > 0); assert.equal(noAnchor.anchorDropped, false); assert.equal(noAnchor.yaw, 0);
  plan = place(plan, 'wheel', 0, 2).plan;
  assert.ok(simulateShip(plan, { steering: 1 }).yaw > 0);
  plan = place(plan, 'anchor', 0, 3).plan;
  const anchored = simulateShip(plan, { anchorDropped: true, steering: 1 });
  assert.equal(anchored.speed, 0); assert.equal(anchored.yaw, 0);
  const invalid = simulateShip(plan, { throttle: 'bad', steering: Infinity, windStrength: NaN, windDirection: Infinity });
  for (const key of ['speed','heading','yaw','windStrength','windDirection','throttle']) assert.ok(Number.isFinite(invalid[key]), key);
});
