import { randomUUID } from 'node:crypto';

export const SHIP_LIMITS = Object.freeze({ perPlot: 3, pieces: 240, coordinate: 6, level: 3, sails: 10, engines: 5 });
export const SHIP_PIECES = Object.freeze([
  'hull-bow', 'hull-mid', 'hull-stern', 'deck', 'wall', 'stairs', 'wheel', 'sail', 'engine', 'anchor', 'cannon',
  'plank', 'ramp', 'ladder-hatch', 'door', 'locker', 'box', 'repair-bench', 'barricade', 'battery', 'switch',
  'tesla-coil', 'shotgun-trap',
]);
export const SHIP_GRADES = Object.freeze(['wood', 'metal']);
const HULL = new Set(['hull-bow', 'hull-mid', 'hull-stern']);
const count = (pieces, type) => pieces.filter((p) => p.type === type).length;
const validPiece = (p) => p && typeof p === 'object' && SHIP_PIECES.includes(p.type) && Number.isInteger(p.x) && Math.abs(p.x) <= SHIP_LIMITS.coordinate &&
  Number.isInteger(p.y) && Math.abs(p.y) <= SHIP_LIMITS.coordinate && Number.isInteger(p.level) && p.level >= 0 && p.level <= SHIP_LIMITS.level &&
  Number.isInteger(p.rotation) && p.rotation >= 0 && p.rotation <= 7 && SHIP_GRADES.includes(p.grade) && typeof p.id === 'string' && /^[\w-]{1,64}$/.test(p.id);

export function validateShipPlan(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.pieces) || input.pieces.length > SHIP_LIMITS.pieces) throw new Error('The ship plan is invalid or exceeds the piece limit.');
  const pieces = input.pieces.map((piece) => ({ ...piece, by: String(piece?.by || '').slice(0, 32) }));
  if (pieces.some((piece) => !validPiece(piece)) || new Set(pieces.map((piece) => piece.id)).size !== pieces.length) throw new Error('The ship plan contains an invalid or duplicate piece.');
  const issues = pieces.length ? shipPlanIssues(pieces) : [];
  if (issues.length) throw new Error(issues[0]);
  return { revision: Number.isSafeInteger(input.revision) && input.revision >= 0 ? input.revision : 0, pieces };
}

export function emptyShipPlan() { return { revision: 0, pieces: [] }; }

export function shipPlanIssues(pieces) {
  const issues = [];
  const hull = pieces.filter((p) => HULL.has(p.type));
  if (!hull.length) issues.push('Place a hull before adding boat fittings.');
  if (hull.length > 1) {
    const remaining = new Set(hull.map((p) => `${p.x},${p.y}`));
    const queue = [remaining.values().next().value]; const reached = new Set(queue);
    while (queue.length) {
      const [x, y] = queue.shift().split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${x + dx},${y + dy}`;
        if (remaining.has(key) && !reached.has(key)) { reached.add(key); queue.push(key); }
      }
    }
    if (reached.size !== remaining.size) issues.push('All hull pieces must form one connected hull.');
  }
  if (count(pieces, 'wheel') > 1) issues.push('A ship can have only one steering wheel.');
  if (count(pieces, 'sail') > SHIP_LIMITS.sails) issues.push(`A ship can have at most ${SHIP_LIMITS.sails} sails.`);
  if (count(pieces, 'engine') > SHIP_LIMITS.engines) issues.push(`A ship can have at most ${SHIP_LIMITS.engines} small engines.`);
  if (count(pieces, 'anchor') > 1) issues.push('A ship can have only one anchor.');
  if (pieces.length > SHIP_LIMITS.pieces) issues.push(`A ship can have at most ${SHIP_LIMITS.pieces} pieces.`);
  return issues;
}

export function applyShipPlanOperation(planInput, operation, by = '') {
  const plan = planInput && Array.isArray(planInput.pieces) ? planInput : emptyShipPlan();
  const pieces = plan.pieces.map((p) => ({ ...p }));
  if (!operation || typeof operation !== 'object') throw new Error('Invalid ship building action.');
  let inverse;
  if (operation.type === 'place') {
    const piece = { id: randomUUID(), type: operation.piece?.type, x: operation.piece?.x, y: operation.piece?.y,
      level: operation.piece?.level ?? 0, rotation: operation.piece?.rotation ?? 0, grade: operation.piece?.grade ?? 'wood', by: String(by).slice(0, 32) };
    if (!validPiece(piece)) throw new Error('Invalid ship piece or station grid position.');
    if (!HULL.has(piece.type) && !pieces.some((p) => HULL.has(p.type))) throw new Error('Place a hull before adding boat fittings.');
    if (HULL.has(piece.type) && pieces.some((p) => HULL.has(p.type) && p.x === piece.x && p.y === piece.y)) throw new Error('Only one hull section can occupy a station cell.');
    const candidate = [...pieces, piece]; const issue = shipPlanIssues(candidate)[0];
    if (issue) throw new Error(issue);
    pieces.push(piece); inverse = { type: 'remove', id: piece.id };
  } else if (operation.type === 'restore') {
    const piece = operation.piece;
    if (!validPiece(piece) || pieces.some((p) => p.id === piece.id)) throw new Error('Invalid or duplicate ship piece.');
    const candidate = [...pieces, { ...piece }]; const issue = shipPlanIssues(candidate)[0];
    if (issue) throw new Error(issue);
    pieces.push({ ...piece }); inverse = { type: 'remove', id: piece.id };
  } else if (operation.type === 'remove') {
    const index = pieces.findIndex((p) => p.id === operation.id);
    if (index < 0) throw new Error('Ship piece no longer exists.');
    const [piece] = pieces.splice(index, 1); const issue = shipPlanIssues(pieces).find((text) => text.includes('connected hull'));
    if (issue) throw new Error(issue);
    inverse = { type: 'restore', piece };
  } else if (operation.type === 'update') {
    const index = pieces.findIndex((p) => p.id === operation.id);
    if (index < 0) throw new Error('Ship piece no longer exists.');
    const previous = pieces[index], changes = operation.changes || {};
    const next = { ...previous, ...Object.fromEntries(['rotation', 'grade', 'level'].filter((k) => Object.hasOwn(changes, k)).map((k) => [k, changes[k]])) };
    if (!validPiece(next)) throw new Error('Invalid ship piece setting.');
    pieces[index] = next;
    inverse = { type: 'update', id: next.id, changes: { rotation: previous.rotation, grade: previous.grade, level: previous.level } };
  } else throw new Error('Unknown ship building action.');
  return { plan: { revision: (Number.isSafeInteger(plan.revision) ? plan.revision : 0) + 1, pieces }, inverse };
}

export function simulateShip(plan, settings = {}) {
  const numeric = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const pieces = plan?.pieces || [];
  const hull = pieces.filter((p) => HULL.has(p.type));
  const sails = pieces.filter((p) => p.type === 'sail');
  const engines = pieces.filter((p) => p.type === 'engine');
  const windDirection = ((numeric(settings.windDirection, 0)) % 360 + 360) % 360;
  const windStrength = Math.max(0, Math.min(1, numeric(settings.windStrength ?? 0.65, 0.65)));
  const steering = Math.max(-1, Math.min(1, numeric(settings.steering, 0)));
  const sailFactor = settings.sailsDeployed === false ? 0 : 1;
  const engineFactor = settings.enginesRunning === false ? 0 : Math.max(-1, Math.min(1, numeric(settings.throttle ?? 1, 0)));
  const anchorDropped = !!settings.anchorDropped && pieces.some((p) => p.type === 'anchor');
  const anchorFactor = anchorDropped ? 0 : 1;
  let xForce = 0, yForce = 0;
  for (const sail of sails) {
    const angle = sail.rotation * Math.PI / 4;
    const relativeWind = (windDirection * Math.PI / 180) - angle;
    const thrust = windStrength * sailFactor * Math.max(0, Math.cos(relativeWind)) * 1.25;
    xForce += Math.cos(angle) * thrust; yForce += Math.sin(angle) * thrust;
  }
  for (const engine of engines) {
    const angle = engine.rotation * Math.PI / 4;
    const thrust = engineFactor * 1.8;
    xForce += Math.cos(angle) * thrust; yForce += Math.sin(angle) * thrust;
  }
  const mass = Math.max(1, hull.length * 1.6 + pieces.filter((p) => !HULL.has(p.type)).length * 0.18);
  const shapeBonus = hull.length > 1 && hull.some((p) => p.type === 'hull-bow') ? 1.08 : 1;
  const shallowDrag = settings.shallowWater ? 0.72 : 1;
  const thrust = Math.hypot(xForce, yForce);
  const speed = anchorFactor ? Math.min(12, (thrust / Math.sqrt(mass)) * shapeBonus * shallowDrag * 2.2) : 0;
  const heading = (Math.atan2(yForce, xForce) * 180 / Math.PI + 360) % 360;
  const imbalance = engines.length > 1 ? (Math.max(...engines.map((e) => e.x)) - Math.min(...engines.map((e) => e.x))) / (SHIP_LIMITS.coordinate * 2) : 0;
  const yaw = speed > 0 ? (pieces.some((p) => p.type === 'wheel') ? steering * 24 : 0) + imbalance * 16 : 0;
  const course = (heading + yaw + 360) % 360;
  const sinkingItems = { cannonballs: Math.max(0, Math.ceil(hull.length * 0.5)), c4: Math.max(1, Math.ceil(hull.length / 5)), rockets: Math.max(1, Math.ceil(hull.length / 2)), hvRockets: Math.max(1, Math.ceil(hull.length / 3)) };
  return { estimate: true, hullCells: hull.length, pieceCount: pieces.length, mass: Number(mass.toFixed(1)), speed: Number(speed.toFixed(1)), heading: Number(course.toFixed(0)), yaw: Number(yaw.toFixed(1)), windDirection, windStrength, throttle: engineFactor, anchorDropped, sinkingItems };
}
