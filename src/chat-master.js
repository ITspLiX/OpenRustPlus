import { randomUUID } from 'node:crypto';
import { createClient } from 'redis';

const RENEW = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) else return 0 end';
const RELEASE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

export function createChatMaster({ redisUrl = '', clusterId = 'default', instanceId = randomUUID(), isEligible = () => true,
  clientFactory = createClient, leaseMs = 12_000, renewMs = 3_000, now = Date.now, logger = console } = {}) {
  const key = `openrustplus:${clusterId}:chat-master`;
  let client = null, connectPromise = null, timer = null, busy = false, stopped = false;
  let leaseValidUntil = redisUrl ? 0 : Number.POSITIVE_INFINITY;
  let leader = !redisUrl, owner = leader ? instanceId : null;
  let state = redisUrl ? 'connecting' : 'standalone';

  const isMaster = () => {
    if (!leader) return false;
    if (!redisUrl) return true;
    try { return now() < leaseValidUntil - Math.min(2000, Math.floor(leaseMs / 3)) && !!isEligible(); } catch { return false; }
  };
  const status = () => ({ mode: redisUrl ? 'redis' : 'standalone', state: leader && !isMaster() ? 'expired' : state, isMaster: isMaster(), instanceId, owner, leaseMs: redisUrl ? leaseMs : null });
  const setState = (next, nextOwner = owner, nextLeader = leader) => { state = next; owner = nextOwner; leader = nextLeader; if (!nextLeader) leaseValidUntil = 0; };
  const setMaster = () => { state = 'master'; owner = instanceId; leader = true; leaseValidUntil = now() + leaseMs; };

  async function connect() {
    if (!client) {
      client = clientFactory({ url: redisUrl, socket: { reconnectStrategy: (retries) => Math.min(250 * (retries + 1), 5000) } });
      client.on('error', (error) => {
        logger.warn('[chat-master] Redis connection error.');
        setState('unavailable', null, false);
      });
      client.on('reconnecting', () => setState('connecting', null, false));
      client.on('ready', () => { if (!stopped) setState('standby', null, false); });
    }
    if (!client.isReady && !client.isOpen && !connectPromise) {
      connectPromise = client.connect().catch((error) => {
        logger.warn('[chat-master] Redis connect failed.');
      }).finally(() => { connectPromise = null; });
    }
    if (connectPromise) await connectPromise;
    return !!client.isReady;
  }

  async function release() {
    if (client?.isReady && leader) {
      try { await client.eval(RELEASE, { keys: [key], arguments: [instanceId] }); } catch { /* The lease expires if Redis is unavailable. */ }
    }
    setState(redisUrl ? 'standby' : 'standalone', null, !redisUrl);
    if (!redisUrl) owner = instanceId;
  }

  async function tick() {
    if (stopped || busy || !redisUrl) return;
    busy = true;
    try {
      if (!isEligible()) { await release(); return; }
      if (!await connect()) { setState('connecting', null, false); return; }
      const current = await client.get(key);
      if (current === instanceId) {
        const renewed = await client.eval(RENEW, { keys: [key], arguments: [instanceId, String(leaseMs)] });
        if (Number(renewed) === 1) { setMaster(); return; }
      }
      const claimed = await client.set(key, instanceId, { NX: true, expiration: { type: 'PX', value: leaseMs } });
      if (claimed === 'OK') { setMaster(); return; }
      const holder = await client.get(key);
      setState(holder ? 'standby' : 'connecting', holder, holder === instanceId);
    } catch (error) {
      logger.warn('[chat-master] Lease check failed.');
      setState(client?.isReady ? 'standby' : 'unavailable', null, false);
    } finally { busy = false; }
  }

  async function start() {
    if (!redisUrl || timer) return status();
    stopped = false;
    timer = setInterval(() => { void tick(); }, renewMs); timer.unref?.();
    await tick();
    return status();
  }

  async function stop() {
    stopped = true; clearInterval(timer); timer = null;
    await release();
    if (client?.isOpen) { try { await client.quit(); } catch { client.destroy?.(); } }
  }

  return { start, stop, tick, isMaster, status };
}
