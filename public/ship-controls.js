export function updateShipKeys(keys, key, down, typing = false) {
  key = String(key).toLowerCase();
  if (!['w', 'a', 's', 'd'].includes(key) || (down && typing)) return false;
  if (down) keys.add(key); else keys.delete(key);
  return true;
}
export function shipControlsFromKeys(keys) {
  return { throttle: Number(keys.has('w')) - Number(keys.has('s')), steering: Number(keys.has('d')) - Number(keys.has('a')) };
}
