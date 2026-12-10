import { pieceFootprintVertices } from './base-geometry.js';

// Plan cells use the approximate 3 m scale of CopyPaste export.
// Plan +Y points south; world +Y points north.
export function baseMapFootprint(base) {
  if (!Number.isFinite(base?.x) || !Number.isFinite(base?.y)) return [];
  const angle = (Number.isFinite(base.mapHeading) ? base.mapHeading : 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return (base.plan?.pieces || []).filter((p) =>
    ['foundation', 'triangle-foundation'].includes(p.type) && p.level === 0 && Number.isFinite(p.x) && Number.isFinite(p.y)
  ).map((p) => pieceFootprintVertices(p.type, p.rotation).map(([dx, dy]) => {
    const x = (p.x + dx) * 3, y = (p.y + dy) * 3;
    return [base.x + x * cos - y * sin, base.y - x * sin - y * cos];
  }));
}
