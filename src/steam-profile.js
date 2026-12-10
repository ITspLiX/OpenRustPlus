import { STEAM_ID } from './steam-link.js';
export function parseSteamNickname(xml, id) {
  if (typeof xml !== 'string' || xml.length > 262144 || xml.match(/<steamID64>\s*(\d+)\s*<\/steamID64>/)?.[1] !== id) return null;
  const value = xml.match(/<steamID>\s*(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))\s*<\/steamID>/);
  const name = (value?.[1] ?? value?.[2] ?? '').replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[entity]).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  return name || null;
}
export function parseSteamProfile(xml, id) {
  if (typeof xml !== 'string' || xml.length > 262144 || xml.match(/<steamID64>\s*(\d+)\s*<\/steamID64>/)?.[1] !== id) return null;
  const tag = xml.match(/<avatarFull>\s*(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))\s*<\/avatarFull>/);
  let avatar = null;
  try {
    const url = new URL((tag?.[1] ?? tag?.[2] ?? '').trim());
    if (url.protocol === 'https:' && (url.hostname === 'steamstatic.com' || url.hostname.endsWith('.steamstatic.com'))) avatar = url.href;
  } catch { /* Private or malformed Steam profile data gets a neutral fallback. */ }
  return { name: parseSteamNickname(xml, id), avatar };
}
export function createSteamProfiles({ fetchFn = fetch, now = Date.now } = {}) {
  const cache = new Map(), pending = new Map();
  const details = async (id) => {
    if (!STEAM_ID.test(id || '')) return null;
    const cached = cache.get(id); if (cached?.until > now()) return cached.profile;
    if (pending.has(id)) return pending.get(id);
    const work = (async () => {
      let profile = null;
      try {
        const response = await fetchFn(`https://steamcommunity.com/profiles/${id}/?xml=1`, { redirect: 'error', signal: AbortSignal.timeout(5000) });
        if (response.ok) {
          const reader = response.body.getReader(); let bytes = 0; const chunks = [];
          try { while (true) { const { value, done } = await reader.read(); if (done) break; bytes += value.length; if (bytes > 262144) { await reader.cancel(); throw new Error('Profile too large'); } chunks.push(Buffer.from(value)); } }
          finally { reader.releaseLock(); }
          profile = parseSteamProfile(Buffer.concat(chunks).toString('utf8'), id);
        }
      } catch { /* Keep sign-in available if Steam profiles are unavailable. */ }
      if (cache.size >= 1000) cache.delete(cache.keys().next().value);
      cache.set(id, { profile, until: now() + (profile?.name ? 300000 : 30000) }); return profile;
    })();
    pending.set(id, work); try { return await work; } finally { pending.delete(id); }
  };
  const nickname = async (id) => (await details(id))?.name || null;
  nickname.details = details;
  return nickname;
}
