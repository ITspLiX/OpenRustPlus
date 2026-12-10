// Loss-aware adapters for external Rust building-plan formats. The UI plan is a
// 3 m schematic, so these deliberately report quantized positions and omissions.
const PIECES = new Set([
  'foundation', 'triangle-foundation', 'floor', 'triangle-floor', 'wall', 'half-wall', 'low-wall',
  'doorway', 'window', 'door', 'double-door', 'stairs', 'ladder-hatch', 'roof', 'triangle-roof',
  'tool-cupboard', 'storage-box', 'large-box', 'bed', 'workbench', 'furnace', 'battery', 'switch',
  'shotgun-trap', 'flame-turret', 'autoturret', 'shelf', 'chair', 'table', 'campfire', 'locker', 'repair-bench', 'tesla-coil',
  'wooden-barricade', 'stone-barricade', 'metal-barricade',
]);
const MAX_ENTITIES = 25_000;
const MAX_PLAN_PIECES = 1_500;
const COPY_PASTE_VERSION = Object.freeze({ Major: 4, Minor: 3, Patch: 1 });
const finite = (n) => Number.isFinite(n);
const number = (n) => typeof n === 'string' && n.trim() ? Number(n) : n;
const id = () => globalThis.crypto?.randomUUID?.() || `import-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

const mappings = [
  [/foundation\.triangle/, 'triangle-foundation'], [/foundation/, 'foundation'],
  [/floor\.triangle/, 'triangle-floor'], [/floor/, 'floor'],
  [/wall\.half/, 'half-wall'], [/wall\.low/, 'low-wall'], [/wall\.doorway|wall\.frame/, 'doorway'],
  [/wall\.window/, 'window'], [/wall\.external/, null], [/wall/, 'wall'],
  [/roof\.triangle/, 'triangle-roof'], [/roof/, 'roof'], [/stairs/, 'stairs'], [/ladder.*hatch|hatch.*ladder/, 'ladder-hatch'],
  [/door\.double|double.*door/, 'double-door'], [/door\./, 'door'],
  [/barricade\.stone/, 'stone-barricade'], [/barricade\.metal/, 'metal-barricade'], [/barricade\.wood/, 'wooden-barricade'],
  [/cupboard\.tool|tool.*cupboard/, 'tool-cupboard'], [/box\.wooden\.large|large.*box/, 'large-box'],
  [/box\.wooden|storage.*box/, 'storage-box'], [/woodbox/, 'storage-box'], [/bed\.|sleepingbag/, 'bed'], [/workbench/, 'workbench'], [/furnace/, 'furnace'],
  [/battery/, 'battery'], [/switch/, 'switch'], [/shotgun.*trap|guntrap/, 'shotgun-trap'], [/flame.*turret/, 'flame-turret'],
  [/autoturret|auto.*turret/, 'autoturret'], [/shelf/, 'shelf'], [/chair/, 'chair'], [/table/, 'table'], [/campfire/, 'campfire'],
  [/locker/, 'locker'], [/repair bench|repairbench/, 'repair-bench'], [/teslacoil|tesla.*coil/, 'tesla-coil'],
];

const exportPrefabs = Object.freeze({
  foundation: 'assets/prefabs/building core/foundation/foundation.prefab',
  'triangle-foundation': 'assets/prefabs/building core/foundation.triangle/foundation.triangle.prefab',
  floor: 'assets/prefabs/building core/floor/floor.prefab',
  'triangle-floor': 'assets/prefabs/building core/floor.triangle/floor.triangle.prefab',
  wall: 'assets/prefabs/building core/wall/wall.prefab',
  'half-wall': 'assets/prefabs/building core/wall.half/wall.half.prefab',
  'low-wall': 'assets/prefabs/building core/wall.low/wall.low.prefab',
  doorway: 'assets/prefabs/building core/wall.doorway/wall.doorway.prefab',
  window: 'assets/prefabs/building core/wall.window/wall.window.prefab',
  door: 'assets/prefabs/building/door.hinged.wood/door.hinged.wood.prefab',
  'double-door': 'assets/prefabs/building/door.double.hinged/door.double.hinged.metal.prefab',
  stairs: 'assets/prefabs/building core/stairs.l/stairs.l.prefab',
  'ladder-hatch': 'assets/prefabs/building/ladder.hatch/ladder.hatch.prefab',
  roof: 'assets/prefabs/building core/roof/roof.prefab',
  'triangle-roof': 'assets/prefabs/building core/roof.triangle/roof.triangle.prefab',
  'tool-cupboard': 'assets/prefabs/deployable/tool cupboard/cupboard.tool.deployed.prefab',
  'storage-box': 'assets/prefabs/deployable/woodenbox/woodbox_deployed.prefab',
  'large-box': 'assets/prefabs/deployable/large wood storage/box.wooden.large.prefab',
  bed: 'assets/prefabs/deployable/sleepingbag/sleepingbag_leather_deployed.prefab',
  workbench: 'assets/prefabs/deployable/tier 1 workbench/workbench1.deployed.prefab',
  furnace: 'assets/prefabs/deployable/furnace/furnace.prefab',
  battery: 'assets/prefabs/deployable/playerioents/electrical/battery.rechargable/battery.rechargable.prefab',
  switch: 'assets/prefabs/deployable/playerioents/simpleswitch/simpleswitch.prefab',
  'shotgun-trap': 'assets/prefabs/deployable/single shot trap/guntrap.deployed.prefab',
  'flame-turret': 'assets/prefabs/npc/flame turret/flameturret.deployed.prefab',
  autoturret: 'assets/prefabs/npc/autoturret/autoturret_deployed.prefab',
  shelf: 'assets/prefabs/deployable/wooden_shelf/woodenshelf.deployed.prefab',
  chair: 'assets/prefabs/deployable/chair/chair.deployed.prefab',
  table: 'assets/prefabs/deployable/table/table.deployed.prefab',
  campfire: 'assets/prefabs/deployable/campfire/campfire.prefab',
  locker: 'assets/prefabs/deployable/locker/locker.deployed.prefab',
  'repair-bench': 'assets/prefabs/deployable/repair bench/repairbench_deployed.prefab',
  'tesla-coil': 'assets/prefabs/deployable/playerioents/teslacoil/teslacoil.deployed.prefab',
  'wooden-barricade': 'assets/prefabs/deployable/barricades/barricade.wood.prefab',
  'stone-barricade': 'assets/prefabs/deployable/barricades/barricade.stone.prefab',
  'metal-barricade': 'assets/prefabs/deployable/barricades/barricade.metal.prefab',
});
const gradeIds = Object.freeze({ twig: 0, wood: 1, stone: 2, metal: 3, armored: 4 });

function pieceFor(prefab) {
  const name = String(prefab || '').toLowerCase().replaceAll('\\', '/');
  for (const [pattern, piece] of mappings) if (pattern.test(name)) return piece;
  return null;
}

function vector(value) {
  if (!value || typeof value !== 'object') return null;
  const x = number(value.x), y = number(value.y), z = number(value.z);
  return finite(x) && finite(y) && finite(z) ? { x, y, z } : null;
}

function gradeOf(value, type) {
  const grade = Number.isInteger(Number(value)) ? Number(value) : String(value || '').toLowerCase();
  if (grade === 0 || ['twig', 'twigs'].includes(grade)) return 'twig';
  if (grade === 1 || grade === 'wood') return 'wood';
  if (grade === 2 || grade === 'stone') return 'stone';
  if (grade === 3 || grade === 'metal') return 'metal';
  if (grade === 4 || ['armored', 'toptier', 'top_tier'].includes(grade)) return 'armored';
  return type.startsWith('foundation') || type.includes('wall') || type.includes('floor') || type.includes('roof') ? 'twig' : 'wood';
}

export function importCopyPastePlan(data, { createId = id } = {}) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.entities)) throw new Error('This is not a uMod/Fortify CopyPaste JSON file.');
  if (!data.entities.length || data.entities.length > MAX_ENTITIES) throw new Error(`CopyPaste files must contain between 1 and ${MAX_ENTITIES} entities.`);
  const pieces = [];
  let unsupported = 0, invalid = 0, quantized = 0;
  for (const [index, entity] of data.entities.entries()) {
    if (!entity || typeof entity !== 'object') { invalid++; continue; }
    const type = pieceFor(entity.prefabname);
    if (!type || !PIECES.has(type)) { unsupported++; continue; }
    const pos = vector(entity.pos || entity.position);
    const rot = vector(entity.rot || entity.rotation) || { x: 0, y: 0, z: 0 };
    if (!pos) { invalid++; continue; }
    // Rust construction cells are three metres. The grid planner has no half-cell sockets.
    const gx = pos.x / 3, gy = pos.z / 3, level = pos.y / 3;
    const x = Math.round(gx), y = Math.round(gy), levelIndex = Math.round(level);
    if (Math.abs(gx - x) > 0.05 || Math.abs(gy - y) > 0.05 || Math.abs(level - levelIndex) > 0.05) quantized++;
    if (Math.abs(x) > 24 || Math.abs(y) > 24 || levelIndex < -2 || levelIndex > 8) { invalid++; continue; }
    const skinValue = entity.skinid == null ? '' : String(entity.skinid).slice(0, 80);
    pieces.push({
      id: String(createId(index)), type, x, y, level: levelIndex,
      rotation: ((Math.round((((rot.y % 360) + 360) % 360) / 90) % 4) + 4) % 4,
      grade: gradeOf(entity.grade, type), skin: skinValue === '0' ? '' : skinValue, by: '',
    });
  }
  if (!pieces.length) throw new Error('No supported building pieces were found in this CopyPaste file.');
  if (pieces.length > MAX_PLAN_PIECES) throw new Error(`This CopyPaste file maps to more than ${MAX_PLAN_PIECES} planner pieces.`);
  const warnings = [];
  if (quantized) warnings.push(`${quantized} positions were rounded to the planner’s 3 m grid.`);
  if (unsupported) warnings.push(`${unsupported} entities are not represented by the planner and were skipped (including containers, wiring, inventories, locks, and unsupported deployables).`);
  if (invalid) warnings.push(`${invalid} entities had invalid coordinates or were outside the planner bounds and were skipped.`);
  warnings.push('The planner cannot preserve exact socket placement, parent links, entity state, inventories, ownership, cupboard authorizations, or wiring. Review the imported layout before relying on it.');
  return { plan: { revision: 0, pieces }, report: { imported: pieces.length, unsupported, invalid, quantized, warnings } };
}

export function exportCopyPastePlan(plan) {
  if (!plan || !Array.isArray(plan.pieces) || plan.pieces.length > MAX_PLAN_PIECES) throw new Error('The base plan is invalid or exceeds the CopyPaste export limit.');
  if (!plan.pieces.length) throw new Error('Add at least one building piece before exporting CopyPaste JSON.');
  const unsupported = plan.pieces.filter((piece) => !piece || !exportPrefabs[piece.type]);
  if (unsupported.length) throw new Error(`${unsupported.length} plan pieces have no CopyPaste prefab mapping.`);
  let skinsOmitted = 0;
  const entities = plan.pieces.map((piece) => {
    const skin = String(piece.skin || '');
    const skinid = /^\d{1,20}$/.test(skin) ? skin : '0';
    if (skin && skinid === '0') skinsOmitted++;
    const isBuildingBlock = ['foundation', 'triangle-foundation', 'floor', 'triangle-floor', 'wall', 'half-wall', 'low-wall', 'doorway', 'window', 'roof', 'triangle-roof'].includes(piece.type);
    const entity = {
      prefabname: exportPrefabs[piece.type], skinid, flags: {},
      pos: { x: String(piece.x * 3), y: String(piece.level * 3), z: String(piece.y * 3) },
      rot: { x: '0', y: String(piece.rotation * 90), z: '0' }, ownerid: 0,
    };
    if (isBuildingBlock) entity.grade = gradeIds[piece.grade];
    return entity;
  });
  const file = {
    default: { position: { x: '0', y: '0', z: '0' }, rotationy: '0', rotationdiff: '0' },
    entities,
    protocol: { items: 2, version: { ...COPY_PASTE_VERSION } },
  };
  const warnings = [
    'This export maps the schematic to 3 m cell centers; Rust socket placement, half-cell walls, stairs, door orientation, and deployable support points are only approximated. Review the file on a test server before using it on a live build.',
    'Inventories, wiring, locks, tool-cupboard authorization, entity state, and ownership are not included.',
  ];
  if (skinsOmitted) warnings.push(`${skinsOmitted} non-numeric skin labels were omitted; numeric skin IDs were preserved.`);
  const openDoorsOmitted = plan.pieces.filter((piece) => ['door', 'double-door'].includes(piece.type) && piece.open).length;
  if (openDoorsOmitted) warnings.push(`${openDoorsOmitted} open doors will export without their open state. Save OpenRustPlus plan JSON to preserve door states.`);
  return { file, report: { exported: entities.length, skinsOmitted, openDoorsOmitted, warnings } };
}
