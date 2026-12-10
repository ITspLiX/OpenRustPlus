import { pieceFootprintVertices } from './base-geometry.js';

const PLATFORMS = new Set(['foundation', 'triangle-foundation', 'floor', 'triangle-floor']);
const WALLS = new Set(['wall', 'half-wall', 'low-wall', 'doorway', 'window', 'door', 'double-door']);
const key = (x, y, level) => `${x},${y},${level}`;

function footprint(piece) {
  return pieceFootprintVertices(piece.type, piece.rotation).map(([x, y]) => [x + piece.x, y + piece.y]);
}

function overlaps(a, b) {
  const pa = footprint(a), pb = footprint(b);
  for (const poly of [pa, pb]) for (let i = 0; i < poly.length; i++) {
    const next = poly[(i + 1) % poly.length], axis = [-(next[1] - poly[i][1]), next[0] - poly[i][0]];
    const project = (p) => p.map(([x, y]) => x * axis[0] + y * axis[1]);
    const aa = project(pa), bb = project(pb);
    if (Math.max(...aa) <= Math.min(...bb) + 1e-9 || Math.max(...bb) <= Math.min(...aa) + 1e-9) return false;
  }
  return true;
}

/** Informational structure checks; these are planning heuristics, not Rust's placement validator. */
export function analyzeBasePlan(plan) {
  const pieces = Array.isArray(plan?.pieces) ? plan.pieces : [];
  const issues = [];
  const platforms = new Map(), walls = new Map();
  const add = (code, pieceIds, message) => issues.push({ code, pieceIds, message });

  for (const piece of pieces) {
    const cell = key(piece.x, piece.y, piece.level);
    if (PLATFORMS.has(piece.type)) {
      if (!platforms.has(cell)) platforms.set(cell, []);
      platforms.get(cell).push(piece);
    }
    if (WALLS.has(piece.type)) {
      const slot = `${cell},${piece.rotation % 2}`;
      if (!walls.has(slot)) walls.set(slot, []);
      walls.get(slot).push(piece);
    }
  }

  for (const group of platforms.values()) for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
    if (overlaps(group[i], group[j])) add('platform-overlap', [group[i].id, group[j].id], 'Platform pieces overlap on the same floor.');
  }
  for (const group of walls.values()) if (group.length > 1) {
    add('wall-slot-overlap', group.map((piece) => piece.id), 'Multiple wall pieces occupy the same wall slot.');
  }

  const hasPlatform = (x, y, level) => (platforms.get(key(x, y, level)) || []).length > 0;
  const lowerWallCount = (piece) => (walls.get(`${key(piece.x, piece.y, piece.level - 1)},0`) || []).length + (walls.get(`${key(piece.x, piece.y, piece.level - 1)},1`) || []).length;
  for (const piece of pieces) {
    if (PLATFORMS.has(piece.type) && piece.level > 0 && !hasPlatform(piece.x, piece.y, piece.level - 1) && lowerWallCount(piece) < 2) {
      add('unsupported-platform', [piece.id], 'Elevated platform has no direct platform support or pair of walls below it.');
    }
    if (WALLS.has(piece.type) && !hasPlatform(piece.x, piece.y, piece.level)) {
      add('wall-without-floor', [piece.id], 'Wall has no platform at its base on this floor.');
    }
    if ((piece.type === 'roof' || piece.type === 'triangle-roof') && piece.level > 0 && !hasPlatform(piece.x, piece.y, piece.level) && lowerWallCount(piece) < 2) {
      add('unsupported-roof', [piece.id], 'Roof has no platform or pair of supporting walls below it.');
    }
  }
  return issues;
}
