import { wallBarrierIntervals } from './base-wall-geometry.js';
const barriers = new Set(['wall', 'half-wall', 'low-wall', 'window', 'doorway', 'door', 'double-door']);
export const WALK_CLEARANCE = 0.12;
export function nearbyDoor(plan, avatar, reach = 1.25) {
  if (!avatar) return null;
  let closest = null, distance = reach;
  for (const piece of plan.pieces || []) {
    if (piece.level !== avatar.level || !['door', 'double-door'].includes(piece.type)) continue;
    const current = Math.hypot(piece.x - avatar.x, piece.y - avatar.y);
    if (current <= distance) { closest = piece; distance = current; }
  }
  return closest;
}
function pointDistance(point, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0;
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}
// Wall segments and frame posts share the renderer’s approximate opening dimensions.
export function canWalkBetween(plan, from, to) {
  if (!from || from.level !== to.level) return true;
  for (const piece of plan.pieces || []) {
    if (piece.level !== to.level || !barriers.has(piece.type)) continue;
    const horizontal = piece.rotation % 2 === 0;
    for (const [left,right] of wallBarrierIntervals(piece)) {
    const a = horizontal ? { x: piece.x + left, y: piece.y } : { x: piece.x, y: piece.y + left };
    const b = horizontal ? { x: piece.x + right, y: piece.y } : { x: piece.x, y: piece.y + right };
    const start = (horizontal ? from.y - piece.y : from.x - piece.x);
    const end = (horizontal ? to.y - piece.y : to.x - piece.x);
    const before = pointDistance(from, a, b), after = pointDistance(to, a, b);
    // Allow escape if a plan edit or initial placement leaves the avatar inside a barrier.
    if (before < WALK_CLEARANCE && after > before + 1e-7 && start * end >= 0) continue;
    if (Math.abs(end - start) > 1e-9) {
      const t = -start / (end - start);
      const along = horizontal ? from.x + t * (to.x - from.x) - piece.x : from.y + t * (to.y - from.y) - piece.y;
      if (t >= 0 && t <= 1 && along >= left && along <= right) return false;
    }
    const distance = Math.min(before, after, pointDistance(a, from, to), pointDistance(b, from, to));
    if (distance < WALK_CLEARANCE - 1e-7) return false;
    }
  }
  return true;
}
