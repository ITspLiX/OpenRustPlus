import { validateBasePlan } from './base-plan.js';
import { validateShipPlan } from './ship-plan.js';

export const DEMO_BASE_ID = 'demo-premium-base';
export const DEMO_SHIP_ID = 'demo-premium-ship';
const basePiece = (id, type, x, y, level = 0, rotation = 0, grade = 'stone') => ({ id, type, x, y, level, rotation, grade, skin: '', by: 'demo' });
const shipPiece = (id, type, x, y, level = 0, rotation = 0, grade = 'wood') => ({ id, type, x, y, level, rotation, grade, by: 'demo' });

export function demoBasePlan() {
  const pieces = [];
  const add = (...args) => pieces.push(basePiece(`demo-base-${pieces.length + 1}`, ...args));
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) add('foundation', x, y);
  for (let x = -3; x <= 3; x++) for (const y of [-3, 3]) {
    if (x === 0 && y === -3) add('doorway', x, y, 0, 0, 'armored');
    else add('wall', x, y, 0, 0, 'armored');
  }
  for (let y = -3; y <= 3; y++) for (const x of [-3, 3]) {
    if (x === -3 && y === 0) add('window', x, y, 0, 1, 'armored');
    else add('wall', x, y, 0, 1, 'armored');
  }
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) add('floor', x, y, 1, 0, 'metal');
  for (let x = -2; x <= 2; x++) for (const y of [-2, 2]) add('wall', x, y, 1, 0, 'metal');
  for (let y = -1; y <= 1; y++) for (const x of [-2, 2]) add('wall', x, y, 1, 1, 'metal');
  add('tool-cupboard', 0, 0, 1, 0, 'armored');
  add('large-box', -1, 0, 1, 0, 'metal');
  add('large-box', 1, 0, 1, 0, 'metal');
  add('workbench', 0, -1, 1, 0, 'metal');
  add('bed', 0, 1, 1, 0, 'metal');
  add('battery', -1, -1, 1, 0, 'metal');
  add('roof', 3, 3, 1, 0, 'metal');
  return validateBasePlan({ revision: 1, pieces });
}

export function demoShipPlan() {
  const pieces = [
    shipPiece('demo-ship-bow', 'hull-bow', -1, 0), shipPiece('demo-ship-mid', 'hull-mid', 0, 0), shipPiece('demo-ship-stern', 'hull-stern', 1, 0),
    shipPiece('demo-ship-deck-left', 'deck', -1, 0, 1), shipPiece('demo-ship-deck-mid', 'deck', 0, 0, 1), shipPiece('demo-ship-deck-right', 'deck', 1, 0, 1),
    shipPiece('demo-ship-wheel', 'wheel', 0, 0, 1), shipPiece('demo-ship-sail', 'sail', 0, 0, 2),
    shipPiece('demo-ship-engine', 'engine', -1, 0, 0, 0), shipPiece('demo-ship-anchor', 'anchor', 1, 0),
    shipPiece('demo-ship-box', 'box', 0, -1, 1), shipPiece('demo-ship-repair', 'repair-bench', 0, 1, 1),
  ];
  return validateShipPlan({ revision: 1, pieces });
}

export function seedDemoBuilders(data, server, owner = 'admin') {
  if (!server?.id) return false;
  data.bases ||= []; data.ships ||= [];
  let changed = false;
  if (!data.bases.some((base) => base.id === DEMO_BASE_ID)) {
    data.bases.push({
      id: DEMO_BASE_ID, serverId: server.id, serverName: server.name || 'Demo Rust Server', mapSize: 3000, seed: 1234,
      name: 'Premium Base Builder Preview', description: 'Sample build with multiple floors, armored walls, openings, storage, and a roof.',
      x: 1500, y: 1500, screenshots: [], plan: demoBasePlan(), builderEditors: [owner], createdBy: owner,
      createdAt: Date.now(), updatedAt: Date.now(),
    });
    changed = true;
  }
  if (!data.ships.some((ship) => ship.id === DEMO_SHIP_ID)) {
    data.ships.push({
      id: DEMO_SHIP_ID, plotId: 'demo-premium-shipyard', plotName: 'Demo Boat Building Station', serverId: server.id,
      serverName: server.name || 'Demo Rust Server', name: 'Premium Ship Builder Preview', plan: demoShipPlan(),
      builderEditors: [owner], createdBy: owner, createdAt: Date.now(), updatedAt: Date.now(),
    });
    changed = true;
  }
  return changed;
}
