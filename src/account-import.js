import crypto from 'node:crypto';

const hash = (code) => crypto.createHash('sha256').update(code).digest('hex');

export function createImportCodes({ now = Date.now, ttlMs = 5 * 60_000, maxActive = 20 } = {}) {
  const codes = new Map();
  return {
    issue(username) {
      for (const [key, value] of codes) if (value.expiresAt + 60000 <= now()) codes.delete(key);
      if (codes.size >= maxActive * 5 || [...codes.values()].filter((v) => v.state === 'waiting' && v.expiresAt > now()).length >= maxActive) throw new Error('Zu viele offene Import-Codes. Bitte später erneut versuchen.');
      const code = crypto.randomBytes(32).toString('base64url');
      const entry = { username, expiresAt: now() + ttlMs, id: crypto.randomUUID(), state: 'waiting' };
      codes.set(hash(code), entry);
      return { code, expiresAt: entry.expiresAt, id: entry.id };
    },
    consume(code) {
      if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(code)) return null;
      const key = hash(code), entry = codes.get(key);
      if (!entry || entry.expiresAt <= now() || entry.state !== 'waiting') return null;
      entry.state = 'importing';
      return { username: entry.username, expiresAt: entry.expiresAt, id: entry.id };
    },
    revoke(code, username) {
      if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(code)) return false;
      const key = hash(code), entry = codes.get(key);
      if (!entry || entry.username !== username || entry.state !== 'waiting' || entry.expiresAt <= now()) return false;
      entry.state = 'revoked';
      return true;
    },
    finish(id, success) {
      const entry = [...codes.values()].find((v) => v.id === id);
      if (entry?.state === 'importing') entry.state = success ? 'completed' : 'failed';
    },
    status(id, username) {
      const entry = [...codes.values()].find((v) => v.id === id && v.username === username);
      if (!entry || entry.expiresAt + 60000 <= now()) return null;
      return { state: entry.expiresAt <= now() && entry.state === 'waiting' ? 'expired' : entry.state, expiresAt: entry.expiresAt };
    },
  };
}

export function validImportedConfig(c) {
  const g = c?.fcm_credentials?.gcm, f = c?.fcm_credentials?.fcm;
  return typeof g?.androidId === 'string' && /^\d{1,24}$/.test(g.androidId)
    && typeof g?.securityToken === 'string' && /^\d{1,24}$/.test(g.securityToken)
    && typeof f?.token === 'string' && f.token.length >= 8 && f.token.length <= 8192
    && typeof c?.expo_push_token === 'string' && c.expo_push_token.length <= 512
    && typeof c?.rustplus_auth_token === 'string' && c.rustplus_auth_token.length >= 8 && c.rustplus_auth_token.length <= 8192;
}
