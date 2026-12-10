import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSkinId } from '../public/skin-id.js';
import { applyBasePlanOperation, emptyBasePlan } from '../src/base-plan.js';
import { exportCopyPastePlan } from '../public/plan-formats.js';
test('skin IDs retain 64-bit precision through assignment and export and support undo', () => {
  const skin = normalizeSkinId('18446744073709551615');
  const initial = applyBasePlanOperation(emptyBasePlan(), { type: 'place', piece: { type: 'door', x: 0, y: 0 } }).plan;
  const edited = applyBasePlanOperation(initial, { type: 'update', id: initial.pieces[0].id, changes: { skin } });
  assert.equal(exportCopyPastePlan(edited.plan).file.entities[0].skinid, skin);
  assert.equal(applyBasePlanOperation(edited.plan, edited.inverse).plan.pieces[0].skin, '');
  assert.equal(normalizeSkinId('000123'), '123'); assert.equal(normalizeSkinId('0'), '');
  for (const invalid of ['-1','1.5','18446744073709551616','not-an-id']) assert.throws(() => normalizeSkinId(invalid), /numeric/);
});
