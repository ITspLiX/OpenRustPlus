import { createHash, randomBytes } from 'node:crypto';

export const STEAM_ID = /^7656119\d{10}$/;
const NS = 'http://specs.openid.net/auth/2.0';
const ENDPOINT = 'https://steamcommunity.com/openid/login';
const TTL = 10 * 60 * 1000;
const digest = (token) => createHash('sha256').update(String(token || '')).digest('hex');

export function steamOrigin(configured, localHost = '') {
  const url = new URL(configured || `http://${localHost}`);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || (!configured && !local)) {
    throw new Error('Set PUBLIC_URL to the HTTPS origin of this OpenRustPlus installation to enable Steam linking.');
  }
  return url.origin;
}

// Pinned Steam provider integration. No untrusted discovery URLs or OP endpoints are fetched.
export function createSteamLinker({ fetchFn = fetch, now = Date.now } = {}) {
  const pending = new Map(), nonces = new Map();
  const cleanup = () => {
    for (const [state, ticket] of pending) if (ticket.expiresAt <= now()) pending.delete(state);
    for (const [nonce, expiresAt] of nonces) if (expiresAt <= now()) nonces.delete(nonce);
  };
  return {
    begin({ username, sessionToken, origin, callbackPath = '/api/me/steam/callback' }) {
      if (!['/api/me/steam/callback', '/api/login/steam/callback'].includes(callbackPath)) throw new Error('Invalid Steam callback.');
      cleanup();
      for (const [state, ticket] of pending) if (ticket.username === username) pending.delete(state);
      if (pending.size >= 1000) throw new Error('Too many Steam link attempts. Try again later.');
      const state = randomBytes(32).toString('base64url');
      const returnTo = `${origin}${callbackPath}?state=${state}`;
      pending.set(state, { username, session: digest(sessionToken), origin, returnTo, expiresAt: now() + TTL });
      const url = new URL(ENDPOINT);
      for (const [key, value] of Object.entries({ ns: NS, mode: 'checkid_setup', return_to: returnTo, realm: `${origin}/`,
        identity: `${NS}/identifier_select`, claimed_id: `${NS}/identifier_select` })) url.searchParams.set(`openid.${key}`, value);
      return url.href;
    },
    async finish(params, { username, sessionToken, origin }) {
      cleanup();
      const ticket = pending.get(params.get('state'));
      if (!ticket || ticket.username !== username || ticket.session !== digest(sessionToken) || ticket.origin !== origin) throw new Error('Steam link request expired or belongs to another browser session. Start again.');
      pending.delete(params.get('state'));
      if ([...params.keys()].some((key) => params.getAll(key).length !== 1)) throw new Error('Invalid Steam response.');
      const get = (key) => params.get(`openid.${key}`);
      const claimed = get('claimed_id') || '';
      const steamId = /^https?:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/.exec(claimed)?.[1];
      const signed = new Set((get('signed') || '').split(','));
      const required = ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle'];
      const nonce = get('response_nonce') || '', stamp = Date.parse(nonce.slice(0, 20));
      if (get('ns') !== NS || get('mode') !== 'id_res' || get('op_endpoint') !== ENDPOINT || !steamId ||
          get('identity') !== claimed || get('return_to') !== ticket.returnTo || !get('sig') || !get('assoc_handle') ||
          required.some((key) => !signed.has(key)) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z.+$/.test(nonce) ||
          !Number.isFinite(stamp) || stamp < now() - TTL || stamp > now() + 120000 || nonces.has(nonce)) throw new Error('Invalid or stale Steam identity response.');
      const body = new URLSearchParams([...params].filter(([key]) => key.startsWith('openid.')));
      body.set('openid.mode', 'check_authentication');
      const response = await fetchFn(ENDPOINT, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
      if (!response.ok) throw new Error('Steam could not verify this response. Try again.');
      const text = await response.text();
      if (text.length > 8192) throw new Error('Invalid Steam verification response.');
      const values = Object.fromEntries(text.trim().split(/\r?\n/).map((line) => { const i = line.indexOf(':'); return [line.slice(0, i), line.slice(i + 1)]; }));
      if (values.ns !== NS || values.is_valid !== 'true') throw new Error('Steam rejected this identity response.');
      nonces.set(nonce, now() + TTL);
      return steamId;
    },
  };
}

export function attachSteamId(users, username, steamId) {
  if (!STEAM_ID.test(steamId)) throw new Error('Invalid Steam ID.');
  const user = users.find((entry) => entry.username === username);
  if (!user) throw new Error('OpenRustPlus user no longer exists.');
  if (user.steamId && user.steamId !== steamId) throw new Error('Unlink your current Steam account before linking another one.');
  if (users.some((entry) => entry.username !== username && entry.steamId === steamId)) throw new Error('That Steam account is already linked to another OpenRustPlus user.');
  user.steamId = steamId; user.steamLinkedAt = Date.now();
}
