import { createHash, randomBytes } from 'node:crypto';

export function createMapSyncCodes({ now = Date.now, ttlMs = 10 * 60_000, maxActive = 20 } = {}) {
  const entries = new Map();
  const digest = (code) => createHash('sha256').update(String(code)).digest('hex');
  const prune = () => { for (const [key, value] of entries) if (value.expiresAt <= now()) entries.delete(key); };
  return {
    issue(username, server) {
      prune();
      if (entries.size >= maxActive) throw new Error('Too many active map sync codes. Wait for one to expire.');
      if (!username || !server?.serverId || !Number.isSafeInteger(Number(server.mapSize)) || !/^\d+$/.test(String(server.seed))) throw new Error('Connect a Rust server before creating a map sync code.');
      const code = randomBytes(32).toString('base64url');
      const expiresAt = now() + ttlMs;
      entries.set(digest(code), { username, serverId: String(server.serverId), mapSize: Number(server.mapSize), seed: String(server.seed), expiresAt, reserved: false });
      return { code, expiresAt, mapSize: Number(server.mapSize), seed: String(server.seed) };
    },
    consume(code) {
      prune();
      const key = digest(code);
      const ticket = entries.get(key);
      if (!ticket) return null;
      entries.delete(key);
      return { ...ticket };
    },
    reserve(code) {
      prune();
      const ticket = entries.get(digest(code));
      if (!ticket || ticket.reserved) return null;
      ticket.reserved = true;
      return { ...ticket };
    },
    release(code) {
      prune();
      const ticket = entries.get(digest(code));
      if (!ticket || !ticket.reserved) return false;
      ticket.reserved = false;
      return true;
    },
    view(code) {
      prune();
      const ticket = entries.get(digest(code));
      return ticket ? { ...ticket } : null;
    },
    get size() { prune(); return entries.size; },
  };
}
