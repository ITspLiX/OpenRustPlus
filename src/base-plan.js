import { randomUUID } from 'node:crypto';

export const BASE_PLAN_LIMITS = Object.freeze({ pieces: 1500, coordinate: 24, level: 8 });
export const BUILD_GRADES = Object.freeze(['twig', 'wood', 'stone', 'metal', 'armored']);
export const BUILD_PIECES = Object.freeze([
  'foundation', 'triangle-foundation', 'floor', 'triangle-floor', 'wall', 'half-wall', 'low-wall',
  'doorway', 'window', 'door', 'double-door', 'stairs', 'ladder-hatch', 'roof', 'triangle-roof',
  'tool-cupboard', 'storage-box', 'large-box', 'bed', 'workbench', 'furnace', 'battery', 'switch',
  'shotgun-trap', 'flame-turret', 'autoturret', 'shelf', 'chair', 'table', 'campfire', 'locker', 'repair-bench', 'tesla-coil',
  'wooden-barricade', 'stone-barricade', 'metal-barricade',
]);

const integer = (n) => Number.isInteger(n);
const validPiece = (p) => p && typeof p === 'object' && BUILD_PIECES.includes(p.type) &&
  integer(p.x) && Math.abs(p.x) <= BASE_PLAN_LIMITS.coordinate && integer(p.y) && Math.abs(p.y) <= BASE_PLAN_LIMITS.coordinate &&
  integer(p.level) && p.level >= -2 && p.level <= BASE_PLAN_LIMITS.level &&
  integer(p.rotation) && p.rotation >= 0 && p.rotation <= 3 && BUILD_GRADES.includes(p.grade) &&
  typeof p.id === 'string' && /^[\w-]{1,64}$/.test(p.id) && typeof (p.skin || '') === 'string' && (p.skin || '').length <= 80 &&
  typeof (p.by || '') === 'string' && (p.by || '').length <= 32 &&
  (p.open === undefined || (typeof p.open === 'boolean' && (!p.open || ['door', 'double-door'].includes(p.type))));

export function validateBasePlan(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.pieces) || input.pieces.length > BASE_PLAN_LIMITS.pieces) throw new Error('The base plan is invalid or exceeds the piece limit.');
  const pieces = input.pieces.map((piece) => ({ ...piece, skin: piece?.skin || '', by: piece?.by || '' }));
  if (pieces.some((piece) => !validPiece(piece)) || new Set(pieces.map((piece) => piece.id)).size !== pieces.length) throw new Error('The base plan contains an invalid or duplicate building piece.');
  return { revision: Number.isSafeInteger(input.revision) && input.revision >= 0 ? input.revision : 0, pieces };
}

export function emptyBasePlan() { return { revision: 0, pieces: [] }; }

export function applyBasePlanOperation(planInput, operation) {
  const plan = planInput && Array.isArray(planInput.pieces) ? planInput : emptyBasePlan();
  const pieces = plan.pieces.map((piece) => ({ ...piece }));
  if (!operation || typeof operation !== 'object') throw new Error('Invalid building action.');
  let inverse;
  if (operation.type === 'batch') {
    const operations = operation.operations;
    if (!Array.isArray(operations) || !operations.length || operations.length > BASE_PLAN_LIMITS.pieces || operations.some((item) => !item || typeof item !== 'object' || item.type === 'batch')) {
      throw new Error('The grouped building action is invalid or too large.');
    }
    let next = { revision: Number.isSafeInteger(plan.revision) ? plan.revision : 0, pieces };
    const inverses = [];
    for (const item of operations) {
      const result = applyBasePlanOperation(next, { ...item, by: operation.by || item.by || '' });
      next = result.plan; inverses.unshift(result.inverse);
    }
    return { plan: { ...next, revision: (Number.isSafeInteger(plan.revision) ? plan.revision : 0) + 1 }, inverse: { type: 'batch', operations: inverses } };
  } else if (operation.type === 'place') {
    const piece = { id: randomUUID(), type: operation.piece?.type, x: operation.piece?.x, y: operation.piece?.y,
      level: operation.piece?.level ?? 0, rotation: operation.piece?.rotation ?? 0, grade: operation.piece?.grade ?? 'twig',
      skin: String(operation.piece?.skin || '').slice(0, 80), by: String(operation.by || '').slice(0, 32), ...(operation.piece?.open === undefined ? {} : { open: operation.piece.open }) };
    if (!validPiece(piece)) throw new Error('Invalid building piece or grid position.');
    if (pieces.length >= BASE_PLAN_LIMITS.pieces) throw new Error(`A base can have at most ${BASE_PLAN_LIMITS.pieces} building pieces.`);
    pieces.push(piece); inverse = { type: 'remove', id: piece.id };
  } else if (operation.type === 'restore') {
    const piece = operation.piece;
    if (!validPiece(piece)) throw new Error('Invalid building piece.');
    if (pieces.some((p) => p.id === piece.id)) throw new Error('That building piece already exists.');
    if (pieces.length >= BASE_PLAN_LIMITS.pieces) throw new Error(`A base can have at most ${BASE_PLAN_LIMITS.pieces} building pieces.`);
    pieces.push({ ...piece }); inverse = { type: 'remove', id: piece.id };
  } else if (operation.type === 'remove') {
    const i = pieces.findIndex((p) => p.id === operation.id);
    if (i < 0) throw new Error('Building piece no longer exists.');
    const [piece] = pieces.splice(i, 1); inverse = { type: 'restore', piece };
  } else if (operation.type === 'update') {
    const i = pieces.findIndex((p) => p.id === operation.id);
    if (i < 0) throw new Error('Building piece no longer exists.');
    const before = pieces[i];
    const changes = operation.changes || {};
    const next = { ...before, ...Object.fromEntries(['x', 'y', 'grade', 'rotation', 'level', 'skin', 'open'].filter((k) => Object.hasOwn(changes, k)).map((k) => [k, changes[k]])) };
    if (!validPiece(next)) throw new Error('Invalid building piece setting.');
    pieces[i] = next; inverse = { type: 'update', id: next.id, changes: Object.fromEntries(['x', 'y', 'grade', 'rotation', 'level', 'skin', 'open'].filter((k) => k !== 'open' || Object.hasOwn(changes, 'open')).map((k) => [k, k === 'open' ? !!before[k] : before[k]])) };
  } else throw new Error('Unknown building action.');
  return { plan: { revision: (Number.isSafeInteger(plan.revision) ? plan.revision : 0) + 1, pieces }, inverse };
}
