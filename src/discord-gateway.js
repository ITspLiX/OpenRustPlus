import WebSocket from 'ws';

const GATEWAY = 'wss://gateway.discord.gg/?v=10&encoding=json';
const INTENTS = 1 | (1 << 9) | (1 << 15); // GUILDS, GUILD_MESSAGES, MESSAGE_CONTENT

export function createDiscordGateway({ getConfig, bot, WebSocketImpl = WebSocket, logger = console, onStatus = () => {} }) {
  let socket = null, heartbeatTimer = null, heartbeatStartTimer = null, reconnectTimer = null, watchdog = null;
  let sequence = null, sessionId = null, resumeUrl = null, heartbeatAck = true, retry = 0, stopped = true;
  let configKey = '', state = 'not_configured', error = null, lastUpdatedAt = Date.now();

  const update = (next, why = null) => { state = next; error = why; lastUpdatedAt = Date.now(); onStatus(getStatus()); };
  const getStatus = () => ({ state, error, updatedAt: lastUpdatedAt });
  const currentConfig = () => getConfig() || {};
  const desiredKey = (c) => c.botToken && c.guildId ? `${c.botToken}:${c.guildId}` : '';
  const clearTimers = () => { clearInterval(heartbeatTimer); clearTimeout(heartbeatStartTimer); clearTimeout(reconnectTimer); clearInterval(watchdog); heartbeatTimer = heartbeatStartTimer = reconnectTimer = watchdog = null; };
  const send = (payload) => { if (socket?.readyState === WebSocketImpl.OPEN) socket.send(JSON.stringify(payload)); };
  const heartbeat = () => { if (!heartbeatAck) { socket?.close(4000, 'Heartbeat timeout'); return; } heartbeatAck = false; send({ op: 1, d: sequence }); };

  const connect = () => {
    if (stopped) return;
    const c = currentConfig(); configKey = desiredKey(c);
    if (!configKey) { update('not_configured'); return; }
    update('connecting');
    let ws;
    try { ws = new WebSocketImpl(resumeUrl || GATEWAY); } catch (e) { update('error', e.message); return scheduleReconnect(); }
    socket = ws;
    ws.on('open', () => update('connecting'));
    ws.on('message', (raw) => {
      let packet; try { packet = JSON.parse(raw.toString()); } catch { return; }
      if (packet.s !== null && packet.s !== undefined) sequence = packet.s;
      if (packet.op === 10) {
        clearInterval(heartbeatTimer); heartbeatAck = true;
        clearTimeout(heartbeatStartTimer);
        const interval = packet.d?.heartbeat_interval;
        if (!Number.isFinite(interval) || interval < 1000) return ws.close(4000, 'Invalid heartbeat interval');
        heartbeatTimer = setInterval(heartbeat, interval);
        heartbeatStartTimer = setTimeout(heartbeat, Math.floor(Math.random() * interval)); heartbeatStartTimer.unref?.();
        if (sessionId && resumeUrl) send({ op: 6, d: { token: c.botToken, session_id: sessionId, seq: sequence } });
        else send({ op: 2, d: { token: c.botToken, intents: INTENTS, properties: { os: process.platform, browser: 'openrustplus', device: 'openrustplus' } } });
      } else if (packet.op === 11) heartbeatAck = true;
      else if (packet.op === 1) heartbeat();
      else if (packet.op === 7) ws.close(4000, 'Discord requested reconnect');
      else if (packet.op === 9) { sessionId = null; resumeUrl = null; ws.close(4000, 'Invalid Discord session'); }
      else if (packet.op === 0) {
        if (packet.t === 'READY') { sessionId = packet.d.session_id; resumeUrl = packet.d.resume_gateway_url; retry = 0; update('connected'); }
        if (packet.t === 'MESSAGE_CREATE') void onMessage(packet.d);
      }
    });
    ws.on('error', (e) => { if (!stopped) update('error', e.message); });
    ws.on('close', (code) => {
      if (socket === ws) socket = null;
      clearInterval(heartbeatTimer); heartbeatTimer = null;
      if (stopped) return;
      if (code === 4004 || code === 4013 || code === 4014) {
        const why = code === 4014 ? 'Enable the Discord Message Content intent for this bot.' : code === 4004 ? 'The Discord bot token was rejected.' : 'Discord rejected the requested Gateway intents.';
        update('error', why); return scheduleReconnect(60_000);
      }
      update('reconnecting'); scheduleReconnect();
    });
  };

  async function onMessage(message) {
    const c = currentConfig();
    if (message.guild_id !== c.guildId || message.author?.bot) return;
    try {
      const answer = await bot.handleTextMessage(message);
      if (answer) await bot.sendChannelMessage(message.channel_id, `OpenRustPlus: ${answer}`);
    } catch (e) { logger.warn(`[discord-gateway] Command handling failed: ${e.message}`); }
  }

  function scheduleReconnect(delay = Math.min(60_000, 1000 * (2 ** Math.min(retry++, 6)))) {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      if (desiredKey(currentConfig()) !== configKey) { sessionId = null; resumeUrl = null; }
      connect();
    }, delay);
  }

  const reconcile = () => {
    const key = desiredKey(currentConfig());
    if (key === configKey && (socket || reconnectTimer || stopped)) return getStatus();
    configKey = key; sessionId = null; resumeUrl = null; retry = 0;
    if (socket) { socket.close(4000, 'Discord settings changed'); socket = null; }
    clearTimeout(reconnectTimer); reconnectTimer = null;
    if (!key) { update('not_configured'); return getStatus(); }
    stopped = false; connect(); return getStatus();
  };

  const start = () => { stopped = false; return reconcile(); };
  const stop = () => { stopped = true; clearTimers(); socket?.close(1000, 'OpenRustPlus stopped'); socket = null; update('stopped'); };
  return { start, stop, reconcile, getStatus };
}
