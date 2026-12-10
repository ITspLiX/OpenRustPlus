import { ORIGINAL_MONUMENT_DATA } from './monument-anchor-data.js';

export function originalMonumentAnchors(site, prefabs) {
  const token = String(site?.token || '').toLowerCase().replace(/_display_name$/, '').replace(/[^a-z0-9]/g, '');
  for (const entry of ORIGINAL_MONUMENT_DATA) {
    if (!entry.tokenPrefixes.some((prefix) => token.startsWith(prefix))) continue;
    const prefab = (prefabs || []).find((point) => point.id === entry.prefabId && [point.x, point.y, point.rotation].every(Number.isFinite) && Math.hypot(point.x - site.x, point.y - site.y) < 1);
    if (prefab) return { prefab, points: entry.points.map((point) => ({ ...point, key: `${point.sourceObject}:${point.localX.toFixed(3)}:${point.localZ.toFixed(3)}` })) };
  }
  return null;
}

export function originalAnchorWorldPosition(prefab, point) {
  if (![prefab?.x, prefab?.y, prefab?.rotation, point?.localX, point?.localZ].every(Number.isFinite)) return null;
  const yaw = prefab.rotation * Math.PI / 180, cos = Math.cos(yaw), sin = Math.sin(yaw);
  return { x: prefab.x + point.localX * cos + point.localZ * sin, y: prefab.y - point.localX * sin + point.localZ * cos };
}
