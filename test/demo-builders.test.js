import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBasePlan } from '../public/base-analysis.js';
import { demoBasePlan, demoShipPlan, seedDemoBuilders, DEMO_BASE_ID, DEMO_SHIP_ID } from '../src/demo-builders.js';
import { simulateShip } from '../src/ship-plan.js';

test('demo premium preview contains valid, playable base and ship plans', () => {
  const base = demoBasePlan(), ship = demoShipPlan();
  assert.ok(base.pieces.length >= 50);
  assert.ok(base.pieces.some((piece) => piece.type === 'tool-cupboard'));
  assert.ok(base.pieces.some((piece) => piece.level > 0));
  assert.deepEqual(analyzeBasePlan(base), []);
  assert.ok(ship.pieces.some((piece) => piece.type === 'hull-bow'));
  assert.ok(simulateShip(ship).speed > 0);
});

test('demo builder seeding is scoped, idempotent, and bound to the demo server', () => {
  const data = { bases: [], ships: [] }, server = { id: 'demo-server', name: 'Demo Server' };
  assert.equal(seedDemoBuilders(data, server, 'preview-admin'), true);
  assert.equal(data.bases[0].id, DEMO_BASE_ID);
  assert.equal(data.ships[0].id, DEMO_SHIP_ID);
  assert.equal(data.bases[0].serverId, server.id);
  assert.equal(data.bases[0].createdBy, 'preview-admin');
  assert.equal(seedDemoBuilders(data, server, 'preview-admin'), false);
  assert.equal(data.bases.length, 1);
  assert.equal(data.ships.length, 1);
  assert.equal(seedDemoBuilders({ bases: [], ships: [] }, null), false);
});
