export function discordOk(value) {
  try {
    if (typeof value !== 'string' || value.length > 300) return false;
    const u = new URL(value);
    return u.protocol === 'https:' && ['discord.com', 'discordapp.com'].includes(u.hostname) && (!u.port || u.port === '443') && !u.username && !u.password && !u.search && !u.hash && /^\/api\/webhooks\/\d+\/[\w-]+$/.test(u.pathname);
  } catch { return false; }
}

const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/@/g, '@\u200b').replace(/[\\*_~|>\[\]()]/g, '\\$&').replace(/`/g, 'ˋ').slice(0, 1800);

export function createDiscordSender({ getUrl, fetchFn = fetch, logger = console, spacingMs = 650, maxPending = 24, now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let queue = Promise.resolve(), pending = 0, last = 0, lastErrorLog = 0, lastResult = 'idle', lastResultAt = 0;
  const reportFailure = (detail = '') => { if (now() - lastErrorLog < 60_000) return; lastErrorLog = now(); logger.warn(`[discord] Webhook request failed${detail}`); };
  const sendDiscord = function sendDiscord(text, url = getUrl()) {
    if (!url || !discordOk(url)) { lastResult = 'not_configured'; lastResultAt = now(); return Promise.resolve(false); }
    if (pending >= maxPending) { lastResult = 'error'; lastResultAt = now(); return Promise.resolve(false); }
    pending++;
    const run = async () => {
      try {
        const delay = Math.max(0, spacingMs - (now() - last)); if (delay) await wait(delay);
        const res = await fetchFn(url, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'OpenRustPlus', content: clean(text), allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(8000) });
        last = now();
        if (!res.ok) { lastResult = 'error'; lastResultAt = now(); reportFailure(` (HTTP ${res.status})`); return false; }
        lastResult = 'ok'; lastResultAt = now();
        return true;
      } catch { lastResult = 'error'; lastResultAt = now(); reportFailure(); return false; }
      finally { pending--; }
    };
    const result = queue.then(run, run); queue = result.then(() => undefined); return result;
  };
  sendDiscord.status = () => ({ state: lastResult, updatedAt: lastResultAt });
  return sendDiscord;
}
