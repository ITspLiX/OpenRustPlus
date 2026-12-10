export const calloutScope = (serverId, info) => serverId && info?.seed != null && Number.isFinite(Number(info.seed)) && Number.isFinite(Number(info.mapSize)) && Number(info.mapSize) > 0 ? `${serverId}:${info.seed}:${info.mapSize}` : null;

import { calloutSiteKey } from '../public/callout-identity.js';

export function validateCalloutPosition(input, monuments, mapSize) {
  const { token, label, x, y } = input || {};
  if (typeof token !== 'string' || !monuments?.some((m) => m.token === token)) throw new Error('Choose a monument on the active map.');
  if (typeof label !== 'string' || !label.trim() || label.length > 100) throw new Error('Invalid callout label.');
  if (![x, y].every(Number.isFinite) || x < -2000 || y < -2000 || x > mapSize + 2000 || y > mapSize + 2000) throw new Error('Callout position is outside the active map.');
  const sites = monuments.filter((m) => m.token === token);
  if (input.siteKey != null && !sites.some((m) => calloutSiteKey(m) === input.siteKey)) throw new Error('Choose a monument on the active map.');
  if (input.siteKey == null && sites.length > 1) throw new Error('Choose a monument on the active map.');
  return { token, label, x, y, ...(input.siteKey != null ? { siteKey: input.siteKey } : {}) };
}
