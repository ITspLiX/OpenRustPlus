import test from 'node:test';
import assert from 'node:assert/strict';
import { exportCopyPastePlan, importCopyPastePlan } from '../public/plan-formats.js';
import { BUILD_PIECES, validateBasePlan } from '../src/base-plan.js';

test('uMod CopyPaste imports recognized building prefabs and Rust grades', () => {
  const file = { default: { position: { x: '0', y: '0', z: '0' } }, protocol: { version: { Major: 4, Minor: 3, Patch: 0 } }, entities: [
    { prefabname: 'assets/prefabs/building core/foundation/foundation.prefab', pos: { x: '0', y: '0', z: '0' }, rot: { x: '0', y: '90', z: '0' }, grade: 2 },
    { prefabname: 'assets/prefabs/building core/wall/wall.window.prefab', pos: { x: '3', y: '3', z: '0' }, rot: { x: '0', y: '180', z: '0' }, grade: 4, skinid: '12345' },
    { prefabname: 'assets/prefabs/deployable/large wood storage/box.wooden.large.prefab', pos: { x: '6', y: '3', z: '0' }, rot: { x: '0', y: '0', z: '0' } },
    { prefabname: 'assets/prefabs/deployable/woodenbox/woodbox_deployed.prefab', pos: { x: '9', y: '3', z: '0' } },
    { prefabname: 'assets/prefabs/deployable/sleepingbag/sleepingbag_leather_deployed.prefab', pos: { x: '12', y: '3', z: '0' } },
  ] };
  const { plan, report } = importCopyPastePlan(file, { createId: (i) => `copypaste-${i}` });
  assert.equal(plan.pieces.length, 5);
  assert.deepEqual(plan.pieces.map((p) => [p.type, p.x, p.level, p.rotation, p.grade]), [
    ['foundation', 0, 0, 1, 'stone'], ['window', 1, 1, 2, 'armored'], ['large-box', 2, 1, 0, 'wood'],
    ['storage-box', 3, 1, 0, 'wood'], ['bed', 4, 1, 0, 'wood'],
  ]);
  assert.equal(plan.pieces[1].skin, '12345');
  assert.equal(report.imported, 5);
  assert.deepEqual(validateBasePlan(plan), plan);
});

test('base palette includes RustPlusDesk furnishings and preserves their CopyPaste prefabs', () => {
  for (const type of ['locker', 'repair-bench', 'tesla-coil', 'wooden-barricade', 'stone-barricade', 'metal-barricade']) {
    assert.ok(BUILD_PIECES.includes(type), `${type} is available in the base planner`);
  }
  const paths = [
    'assets/prefabs/deployable/locker/locker.deployed.prefab',
    'assets/prefabs/deployable/repair bench/repairbench_deployed.prefab',
    'assets/prefabs/deployable/playerioents/teslacoil/teslacoil.deployed.prefab',
    'assets/prefabs/deployable/barricades/barricade.wood.prefab',
    'assets/prefabs/deployable/barricades/barricade.stone.prefab',
    'assets/prefabs/deployable/barricades/barricade.metal.prefab',
  ];
  const source = { entities: paths.map((prefabname, index) => ({ prefabname, pos: { x: String(index * 3), y: '0', z: '0' } })) };
  const imported = importCopyPastePlan(source, { createId: (index) => `fixture-${index}` }).plan;
  assert.deepEqual(imported.pieces.map((piece) => piece.type), ['locker', 'repair-bench', 'tesla-coil', 'wooden-barricade', 'stone-barricade', 'metal-barricade']);
  const { file } = exportCopyPastePlan(imported);
  assert.deepEqual(file.entities.map((entity) => entity.prefabname), paths);
});

test('uMod CopyPaste import reports unsupported entities and rounded socket coordinates', () => {
  const { plan, report } = importCopyPastePlan({ entities: [
    { prefabname: 'assets/prefabs/building core/wall/wall.prefab', pos: { x: '1.5', y: '0', z: '0' }, rot: { x: '0', y: '45', z: '0' } },
    { prefabname: 'assets/prefabs/deployable/woodenbox/box.wooden.small.prefab', pos: { x: '0', y: '0', z: '0' } },
    { prefabname: 'assets/prefabs/locks/keylock/lock.key.prefab', pos: { x: '0', y: '0', z: '0' } },
  ] }, { createId: (i) => `copypaste-${i}` });
  assert.equal(plan.pieces.length, 2);
  assert.equal(report.quantized, 1);
  assert.equal(report.unsupported, 1);
  assert.ok(report.warnings.some((warning) => warning.includes('parent links')));
});

test('uMod CopyPaste import rejects empty, malformed, and oversized files', () => {
  assert.throws(() => importCopyPastePlan({}), /not a uMod\/Fortify CopyPaste/);
  assert.throws(() => importCopyPastePlan({ entities: [] }), /between 1 and/);
  assert.throws(() => importCopyPastePlan({ entities: [{ prefabname: 'unknown', pos: { x: 0, y: 0, z: 0 } }] }), /No supported/);
  assert.throws(() => importCopyPastePlan({ entities: Array(25_001).fill({}) }), /between 1 and/);
  const foundation = { prefabname: 'assets/prefabs/building core/foundation/foundation.prefab', pos: { x: '0', y: '0', z: '0' } };
  assert.throws(() => importCopyPastePlan({ entities: Array(1_501).fill(foundation) }), /more than 1500/);
});

test('uMod CopyPaste export uses the plugin file structure and round-trips planner pieces', () => {
  const pieces = BUILD_PIECES.map((type, i) => ({
    id: `piece-${i}`, type, x: (i % 5) - 2, y: Math.floor(i / 5) - 2, level: i % 3 - 1,
    rotation: i % 4, grade: ['twig', 'wood', 'stone', 'metal', 'armored'][i % 5], skin: i === 0 ? '76561198012345678' : '', by: 'builder',
  }));
  const { file, report } = exportCopyPastePlan({ revision: 9, pieces });
  assert.deepEqual(Object.keys(file).sort(), ['default', 'entities', 'protocol']);
  assert.deepEqual(file.default, { position: { x: '0', y: '0', z: '0' }, rotationy: '0', rotationdiff: '0' });
  assert.deepEqual(file.protocol, { items: 2, version: { Major: 4, Minor: 3, Patch: 1 } });
  assert.deepEqual(Object.keys(file.entities[0]).sort(), ['flags', 'grade', 'ownerid', 'pos', 'prefabname', 'rot', 'skinid']);
  assert.equal(file.entities[0].skinid, '76561198012345678');
  assert.equal(file.entities.length, BUILD_PIECES.length);
  assert.equal(report.exported, BUILD_PIECES.length);
  assert.equal(report.skinsOmitted, 0);
  const imported = importCopyPastePlan(file, { createId: (i) => `roundtrip-${i}` }).plan;
  assert.deepEqual(imported.pieces.map((p) => [p.type, p.x, p.y, p.level, p.rotation]), pieces.map((p) => [p.type, p.x, p.y, p.level, p.rotation]));
  assert.equal(imported.pieces[0].skin, '76561198012345678');
  assert.deepEqual(validateBasePlan(imported), imported);
});

test('uMod CopyPaste export reports omitted skin labels and rejects empty plans', () => {
  const { report } = exportCopyPastePlan({ pieces: [{ id: 'one', type: 'foundation', x: 0, y: 0, level: 0, rotation: 0, grade: 'stone', skin: 'armored-red' }] });
  assert.equal(report.skinsOmitted, 1);
  assert.throws(() => exportCopyPastePlan({ pieces: [] }), /at least one/);
});
test('CopyPaste reports open-door state loss instead of silently preserving an unsupported state', () => {
  const piece = { id: 'door-one', type: 'door', x: 0, y: 0, level: 0, rotation: 0, grade: 'wood', open: true };
  const native = validateBasePlan(JSON.parse(JSON.stringify({ pieces: [piece] })));
  assert.equal(native.pieces[0].open, true);
  const { file, report } = exportCopyPastePlan(native);
  assert.equal(report.openDoorsOmitted, 1);
  assert.ok(report.warnings.some((warning) => /open state/.test(warning)));
  assert.equal(Object.hasOwn(file.entities[0], 'open'), false);
});
