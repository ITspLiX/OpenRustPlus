export function rotateGrid(x, y, quarterTurns = 0) {
  switch (((quarterTurns % 4) + 4) % 4) {
    case 1: return { x: -y, y: x };
    case 2: return { x: -x, y: -y };
    case 3: return { x: y, y: -x };
    default: return { x, y };
  }
}

export function projectIsometric(x, y, level, { unit, yaw = 0, centerX = 0, centerY = 0 }) {
  const point = rotateGrid(x, y, yaw);
  return { x: centerX + (point.x - point.y) * unit / 2, y: centerY + (point.x + point.y) * unit / 4 - level * unit * 0.82 };
}

export function unprojectIsometric(screenX, screenY, level, { unit, yaw = 0, centerX = 0, centerY = 0 }) {
  const dx = (screenX - centerX) * 2 / unit;
  const dy = (screenY - centerY + level * unit * 0.82) * 4 / unit;
  const rx = (dx + dy) / 2, ry = (dy - dx) / 2;
  const point = rotateGrid(rx, ry, -yaw);
  return { x: point.x, y: point.y };
}

export function fitIsometricCamera(width, height, pieces, { yaw = 0, zoom = 1, offsetX = 0, offsetY = 0 } = {}) {
  const points = Array.isArray(pieces) && pieces.length ? pieces : [{ x: -13, y: -13, level: 0 }, { x: 13, y: 13, level: 0 }];
  const xs = points.map((piece) => piece.x), ys = points.map((piece) => piece.y), levels = points.map((piece) => piece.level || 0);
  const spanX = Math.max(...xs) - Math.min(...xs) + 1, spanY = Math.max(...ys) - Math.min(...ys) + 1;
  const minLevel = Math.min(...levels), maxLevel = Math.max(...levels), levelSpan = maxLevel - minLevel;
  const diagonal = spanX + spanY;
  const horizontalUnit = width * 0.82 * 2 / (diagonal + 1);
  const verticalUnit = height * 0.72 / (diagonal / 4 + levelSpan * 0.82 + 1.2);
  const unit = Math.max(4, Math.min(horizontalUnit, verticalUnit)) * Math.max(0.35, Math.min(zoom, 3));
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2, midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rotated = rotateGrid(midX, midY, yaw), midLevel = (minLevel + maxLevel) / 2;
  return {
    unit, yaw,
    centerX: width / 2 - (rotated.x - rotated.y) * unit / 2 + offsetX,
    centerY: height / 2 - (rotated.x + rotated.y) * unit / 4 + midLevel * unit * 0.82 + offsetY,
  };
}

export function pieceIsPlatform(type) { return ['foundation', 'triangle-foundation', 'floor', 'triangle-floor'].includes(type); }
export function pieceIsWall(type) { return ['wall', 'half-wall', 'low-wall', 'doorway', 'window', 'door', 'double-door'].includes(type); }
export function pieceWallHeight(type) { return type === 'low-wall' ? 0.34 : type === 'half-wall' ? 0.56 : 1; }
export function pieceFootprint(type) { return ['triangle-foundation', 'triangle-floor', 'triangle-roof'].includes(type) ? 'triangle' : 'square'; }
export function pieceFootprintVertices(type, rotation = 0) {
  const vertices = pieceFootprint(type) === 'triangle'
    ? [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]
    : [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  return vertices.map(([x, y]) => {
    const point = rotateGrid(x, y, rotation);
    return [point.x, point.y];
  });
}
