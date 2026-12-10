// Rust map coordinates use positive y toward north. Measurements use metres.
export function measureRoute(from, to) {
  if (![from?.x, from?.y, to?.x, to?.y].every(Number.isFinite)) return null;
  const dx = to.x - from.x, dy = to.y - from.y;
  return { distance: Math.hypot(dx, dy), bearing: (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360 };
}
