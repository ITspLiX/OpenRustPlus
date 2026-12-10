export function baseMapMismatch(base, info) {
  if (!base || !info) return false;
  return ['mapSize', 'seed', 'wipeTime'].some((key) => Number.isFinite(base[key]) && Number.isFinite(info[key]) && base[key] !== info[key]) ||
    (typeof base.mapName === 'string' && typeof info.map === 'string' && base.mapName !== info.map);
}
