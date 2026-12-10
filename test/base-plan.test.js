import test from 'node:test';
import assert from 'node:assert/strict';
test('door open state is validated, retained on import and reversible', () => {
  const placed = applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'door', x: 0, y: 0 } });
  const id = placed.plan.pieces[0].id;
  const opened = applyBasePlanOperation(placed.plan, { type: 'update', id, changes: { open: true } });
  assert.equal(validateBasePlan(opened.plan).pieces[0].open, true);
  const copied = applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { ...opened.plan.pieces[0], x: 1 } });
  assert.equal(copied.plan.pieces[0].open, true);
  assert.equal(applyBasePlanOperation(opened.plan, opened.inverse).plan.pieces[0].open, false);
  assert.throws(() => applyBasePlanOperation(opened.plan, { type: 'update', id, changes: { open: 'yes' } }), /Invalid/);
});
import { applyBasePlanOperation, BUILD_PIECES, emptyBasePlan, validateBasePlan } from '../src/base-plan.js';

test('base plan operations validate pieces and can be undone with their inverse', () => {
  const placed = applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'foundation', x: 0, y: -2, grade: 'stone' }, by: 'alice' });
  assert.equal(placed.plan.revision, 1);
  assert.equal(placed.plan.pieces[0].grade, 'stone');
  const removed = applyBasePlanOperation(placed.plan, placed.inverse);
  assert.equal(removed.plan.pieces.length, 0);
  const restored = applyBasePlanOperation(removed.plan, removed.inverse);
  assert.equal(restored.plan.pieces[0].id, placed.plan.pieces[0].id);
  assert.equal(restored.plan.revision, 3);
});

test('base plan piece rotation and grade edits are reversible', () => {
  const placed = applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'wall', x: 2, y: 3 } });
  const id = placed.plan.pieces[0].id;
  const changed = applyBasePlanOperation(placed.plan, { type: 'update', id, changes: { grade: 'armored', rotation: 2 } });
  assert.equal(changed.plan.pieces[0].grade, 'armored');
  assert.equal(changed.plan.pieces[0].rotation, 2);
  const reverted = applyBasePlanOperation(changed.plan, changed.inverse);
  assert.equal(reverted.plan.pieces[0].grade, 'twig');
  assert.equal(reverted.plan.pieces[0].rotation, 0);
});

test('group moves apply atomically, validate every piece, and undo as one revision', () => {
  const original = applyBasePlanOperation(emptyBasePlan(), { type: 'batch', by: 'alice', operations: [
    { type: 'place', piece: { type: 'foundation', x: 0, y: 0 } },
    { type: 'place', piece: { type: 'wall', x: 1, y: 0 } },
  ] }).plan;
  const ids = original.pieces.map((piece) => piece.id);
  const moved = applyBasePlanOperation(original, { type: 'batch', operations: ids.map((id, i) => ({
    type: 'update', id, changes: { x: i + 4, y: 3, level: 1 },
  })) });
  assert.equal(moved.plan.revision, original.revision + 1);
  assert.deepEqual(moved.plan.pieces.map(({ x, y, level }) => ({ x, y, level })), [
    { x: 4, y: 3, level: 1 }, { x: 5, y: 3, level: 1 },
  ]);
  const undone = applyBasePlanOperation(moved.plan, moved.inverse);
  assert.deepEqual(undone.plan.pieces, original.pieces);
  assert.equal(undone.plan.revision, moved.plan.revision + 1);

  assert.throws(() => applyBasePlanOperation(original, { type: 'batch', operations: [
    { type: 'update', id: ids[0], changes: { x: 2 } },
    { type: 'update', id: ids[1], changes: { x: 25 } },
  ] }), /Invalid building piece setting/);
  assert.equal(original.pieces[0].x, 0, 'a failed batch leaves the input plan untouched');
});

test('base plan rejects invalid map coordinates and unsupported pieces', () => {
  assert.ok(BUILD_PIECES.includes('tool-cupboard'));
  assert.throws(() => applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'admin-abuse', x: 0, y: 0 } }));
  assert.throws(() => applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'wall', x: 25, y: 0 } }));
});

test('base plan import validates exported plans and rejects duplicate or malformed pieces', () => {
  const plan = applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'foundation', x: 0, y: 1 } }).plan;
  assert.deepEqual(validateBasePlan(plan).pieces, plan.pieces);
  assert.throws(() => validateBasePlan({ pieces: [{ ...plan.pieces[0] }, { ...plan.pieces[0] }] }), /duplicate/);
  assert.throws(() => validateBasePlan({ pieces: [{ ...plan.pieces[0], x: 100 }] }), /invalid/);
  assert.throws(() => validateBasePlan({ pieces: Array(1501).fill(plan.pieces[0]) }), /piece limit/);
});
