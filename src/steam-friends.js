import { createHash } from 'node:crypto';
import { STEAM_ID } from './steam-link.js';

const CACHE_MS = 5 * 60 * 1000;
const cleanName = (value) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) : '';
class SteamApiError extends Error {
  constructor(state, message) { super(message); this.state = state; }
}

export function createSteamFriends({ getKey, fetchFn = fetch, now = Date.now } = {}) {
  const lists = new Map(), profiles = new Map(), inflight = new Map();
  function prune(cache, limit) {
    for (const [id, entry] of cache) if (entry.expiresAt <= now()) cache.delete(id);
    while (cache.size >= limit) cache.delete(cache.keys().next().value);
  }
  async function request(method, params, apiKey) {
    const version = method === 'GetPlayerSummaries' ? 2 : 1;
    const url = new URL(`https://api.steampowered.com/ISteamUser/${method}/v${version}/`);
    for (const [key, value] of Object.entries({ ...params, key: apiKey, format: 'json' })) url.searchParams.set(key, value);
    try {
      const response = await fetchFn(url.href, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Accept: 'application/json' } });
      if (response.status === 401 && method === 'GetFriendList') throw new SteamApiError('private', 'Steam did not allow access to your friends list. Check your Steam privacy settings and ask an administrator to check the API key.');
      if (response.status === 429) throw new SteamApiError('rate_limited', 'Steam is rate limiting requests. Try again in a few minutes.');
      if (!response.ok) throw new SteamApiError('unavailable', 'Steam friends are unavailable. Ask an administrator to check the Steam Web API key.');
      if (Number(response.headers?.get('content-length') || 0) > 2_000_000) throw new Error('Oversized response');
      const text = await response.text();
      if (text.length > 2_000_000) throw new Error('Oversized response');
      return JSON.parse(text);
    } catch (error) {
      if (error instanceof SteamApiError) throw error;
      // Fetch errors may contain the request URL, which includes a secret key.
      throw new SteamApiError('unavailable', 'Could not read Steam friends. Try again later.');
    }
  }
  async function friendList(steamId, apiKey, prefix) {
    const cacheKey = `${prefix}:${steamId}`;
    const cached = lists.get(cacheKey);
    if (cached?.expiresAt > now()) {
      if (cached.error) throw cached.error;
      return cached.ids;
    }
    if (inflight.has(cacheKey)) return inflight.get(cacheKey);
    const pending = (async () => {
      try {
        const data = await request('GetFriendList', { steamid: steamId, relationship: 'friend' }, apiKey);
        const friends = data?.friendslist?.friends;
        if (!Array.isArray(friends) || friends.length > 10000) throw new SteamApiError('unavailable', 'Steam returned an invalid friends list.');
        const ids = [...new Set(friends.filter((entry) => entry?.relationship === 'friend' && typeof entry.steamid === 'string' && STEAM_ID.test(entry.steamid) && entry.steamid !== steamId).map((entry) => entry.steamid))];
        prune(lists, 100); lists.set(cacheKey, { ids, expiresAt: now() + CACHE_MS });
        return ids;
      } catch (error) {
        prune(lists, 100); lists.set(cacheKey, { error, expiresAt: now() + 30000 }); throw error;
      } finally { inflight.delete(cacheKey); }
    })();
    inflight.set(cacheKey, pending); return pending;
  }
  async function namesFor(ids, apiKey, prefix) {
    const missing = ids.filter((id) => !(profiles.get(`${prefix}:${id}`)?.expiresAt > now()));
    for (let start = 0; start < missing.length; start += 100) {
      const batch = missing.slice(start, start + 100);
      const batchKey = `${prefix}:profiles:${batch.join(',')}`;
      if (!inflight.has(batchKey)) {
        const pending = (async () => {
          let players = [], failed = false;
          try {
            const data = await request('GetPlayerSummaries', { steamids: batch.join(',') }, apiKey);
            if (!Array.isArray(data?.response?.players)) throw new Error('Invalid summaries');
            players = data.response.players;
          } catch { failed = true; }
          const allowed = new Set(batch), names = new Map();
          for (const player of players) if (player && allowed.has(player.steamid)) names.set(player.steamid, cleanName(player.personaname));
          for (const id of batch) {
            prune(profiles, 5000);
            profiles.set(`${prefix}:${id}`, { name: names.get(id) || id, expiresAt: now() + (failed ? 30000 : CACHE_MS) });
          }
        })();
        inflight.set(batchKey, pending);
        try { await pending; } finally { inflight.delete(batchKey); }
      } else await inflight.get(batchKey);
    }
    return new Map(ids.map((id) => [id, profiles.get(`${prefix}:${id}`)?.name || id]));
  }
  return {
    clear() { lists.clear(); profiles.clear(); },
    async getCandidates(steamId, users) {
      if (!STEAM_ID.test(steamId || '')) return { state: 'link_required', friends: [], message: 'Link your Steam account under Account before loading friends.' };
      const apiKey = String(getKey?.() || '').trim();
      if (!/^[a-f0-9]{32}$/i.test(apiKey)) return { state: 'unconfigured', friends: [], message: 'Ask an administrator to configure a Steam Web API key under Admin → Steam friends.' };
      const prefix = createHash('sha256').update(apiKey).digest('hex');
      try {
        const ids = await friendList(steamId, apiKey, prefix);
        const local = new Map(users.filter((user) => STEAM_ID.test(user.steamId || '') && user.steamId !== steamId).map((user) => [user.steamId, user]));
        const linkedIds = ids.filter((id) => local.has(id));
        const names = await namesFor(linkedIds, apiKey, prefix);
        const friends = linkedIds.map((id) => ({ steamId: id, name: names.get(id), canInvite: ['member', 'admin'].includes(local.get(id).role),
          reason: ['member', 'admin'].includes(local.get(id).role) ? '' : 'This user needs the member role before they can build.' }));
        friends.sort((a, b) => a.name.localeCompare(b.name, 'en'));
        return { state: 'ready', friends, totalFriends: ids.length, unlinkedFriends: ids.length - linkedIds.length };
      } catch (error) { return { state: error.state || 'unavailable', friends: [], message: error.message }; }
    },
  };
}
