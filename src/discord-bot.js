import crypto from 'node:crypto';

const API = 'https://discord.com/api/v10';
const EPHEMERAL = 1 << 6;
const clean = (value, max = 1800) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/@/g, '@\u200b').slice(0, max);
const id = (value) => typeof value === 'string' && /^\d{5,24}$/.test(value);

export const DISCORD_BOT_COMMANDS = [
  { name: 'rust_status', description: 'Show Rust server status and player count' },
  { name: 'rust_events', description: 'Show recent Rust server events' },
  { name: 'rust_devices', description: 'List paired smart switches' },
  { name: 'rust_chat', description: 'Send a message to Rust team chat', options: [{ name: 'message', description: 'Message to send', type: 3, required: true, max_length: 100 }] },
  { name: 'rust_switch', description: 'Control a paired smart switch', options: [
    { name: 'device', description: 'Switch name', type: 3, required: true, max_length: 80 },
    { name: 'action', description: 'Switch action', type: 3, required: true, choices: [{ name: 'On', value: 'on' }, { name: 'Off', value: 'off' }, { name: 'Toggle', value: 'toggle' }] },
  ] },
];

export function verifyDiscordRequest({ publicKey, signature, timestamp, body, now = Date.now(), maxAgeMs = 5 * 60_000 }) {
  if (!/^[a-f\d]{64}$/i.test(publicKey || '') || !/^[a-f\d]{128}$/i.test(signature || '') || !/^\d{10,16}$/.test(timestamp || '') || !Buffer.isBuffer(body)) return false;
  const sentAt = Number(timestamp) * (timestamp.length <= 10 ? 1000 : 1);
  if (!Number.isFinite(sentAt) || Math.abs(now - sentAt) > maxAgeMs) return false;
  try {
    const derPrefix = Buffer.from('302a300506032b6570032100', 'hex');
    const key = crypto.createPublicKey({ key: Buffer.concat([derPrefix, Buffer.from(publicKey, 'hex')]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.concat([Buffer.from(timestamp), body]), key, Buffer.from(signature, 'hex'));
  } catch { return false; }
}

const optionsOf = (interaction) => Object.fromEntries((interaction.data?.options || []).map((o) => [o.name, o.value]));

export function createDiscordBot({ getConfig, rust, fetchFn = fetch, now = Date.now, logger = console }) {
  let lastAlertAt = 0;
  const cfg = () => getConfig() || {};
  const authorized = (interaction, command) => {
    if (!interaction.guild_id || interaction.guild_id !== cfg().guildId) return false;
    const roles = cfg().commandRoles?.[command] || [];
    if (roles.length) return (interaction.member?.roles || []).some((r) => roles.includes(r));
    // Read-only queries are available to guild members. Writes require an explicit role or Manage Guild.
    if (command === 'rust_status' || command === 'rust_events' || command === 'rust_devices') return true;
    const permissions = BigInt(interaction.member?.permissions || '0');
    return (permissions & 32n) === 32n || (permissions & 8n) === 8n;
  };
  const execute = async (interaction) => {
    const command = interaction.data?.name;
    if (!DISCORD_BOT_COMMANDS.some((c) => c.name === command)) return 'Unknown command.';
    if (!authorized(interaction, command)) return 'You are not allowed to use this command.';
    if (!rust.connected) return 'OpenRustPlus is not connected to a Rust server.';
    const o = optionsOf(interaction);
    if (command === 'rust_status') {
      const i = rust.s.info;
      return i ? `${clean(i.name || 'Rust server', 100)} — ${i.players}/${i.maxPlayers} players${i.queued ? `, ${i.queued} queued` : ''}` : 'Server is connected; status data is not available yet.';
    }
    if (command === 'rust_events') {
      const events = (rust.s.events || []).slice(0, 8);
      return events.length ? events.map((e) => `• ${clean(e.text, 220)}`).join('\n') : 'No recent events.';
    }
    if (command === 'rust_devices') {
      const devices = rust.devices.filter((d) => d.type === 'switch' && d.chat !== false).slice(0, 25);
      return devices.length ? devices.map((d) => `• ${clean(d.name, 80)}: ${d.value ? 'on' : 'off'}${d.online === false ? ' (offline)' : ''}`).join('\n') : 'No chat-enabled smart switches are paired.';
    }
    if (command === 'rust_chat') {
      const message = clean(o.message, 100).trim();
      if (!message) return 'Message cannot be empty.';
      rust.sendChat(`[Discord ${clean(interaction.member?.user?.username || 'user', 32)}] ${message}`);
      return 'Message queued for Rust team chat.';
    }
    const query = String(o.device || '').trim().toLocaleLowerCase();
    const matches = rust.devices.filter((d) => d.type === 'switch' && d.chat !== false && (d.name || '').toLocaleLowerCase() === query);
    if (matches.length !== 1) return matches.length ? 'That switch name is ambiguous; use its exact unique name.' : 'Switch not found or not enabled for chat control.';
    const device = matches[0];
    const value = o.action === 'toggle' ? !device.value : o.action === 'on';
    await rust.setSwitch(device.entityId, value);
    return `${clean(device.name, 80)} switched ${value ? 'on' : 'off'}.`;
  };
  const postFollowup = async (interaction, content) => {
    const applicationId = cfg().applicationId;
    const url = `${API}/webhooks/${applicationId}/${interaction.token}`;
    const response = await fetchFn(url, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: clean(content), flags: EPHEMERAL, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Discord follow-up failed with HTTP ${response.status}`);
  };
  const handleTextMessage = async (message) => {
    const c = cfg();
    if (!message?.guild_id || message.guild_id !== c.guildId || message.author?.bot || typeof message.content !== 'string') return null;
    const prefix = String(c.commandPrefix || '!');
    if (!message.content.startsWith(prefix)) return null;
    const [rawName, ...args] = message.content.slice(prefix.length).trim().split(/\s+/);
    const name = String(rawName || '').toLowerCase();
    const command = DISCORD_BOT_COMMANDS.find((entry) => entry.name === name);
    if (!command) return null;
    let options = [];
    if (name === 'rust_chat') options = [{ name: 'message', value: message.content.slice(prefix.length + rawName.length).trim() }];
    if (name === 'rust_switch') {
      const match = message.content.slice(prefix.length + rawName.length).trim().match(/^(.+)\s+(on|off|toggle)$/i);
      if (match) options = [{ name: 'device', value: match[1] }, { name: 'action', value: match[2].toLowerCase() }];
    }
    return execute({ guild_id: message.guild_id, member: { roles: message.member?.roles || [], permissions: '0', user: message.author }, data: { name, options } });
  };
  const sendChannelMessage = async (channelId, content) => {
    const c = cfg();
    if (!c.botToken || !id(channelId)) return false;
    const response = await fetchFn(`${API}/channels/${channelId}/messages`, { method: 'POST', redirect: 'error', headers: { Authorization: `Bot ${c.botToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: clean(content), allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(8000) });
    return response.ok;
  };
  const handle = async (req, res) => {
    const c = cfg(), body = req.body;
    if (!verifyDiscordRequest({ publicKey: c.publicKey, signature: req.get('x-signature-ed25519'), timestamp: req.get('x-signature-timestamp'), body, now: now() })) return res.status(401).json({ error: 'Invalid Discord request signature' });
    let interaction;
    try { interaction = JSON.parse(body.toString('utf8')); } catch { return res.status(400).json({ error: 'Invalid JSON' }); }
    if (interaction.type === 1) return res.json({ type: 1 });
    if (interaction.type !== 2 || !interaction.token || !c.applicationId) return res.status(400).json({ error: 'Unsupported Discord interaction' });
    res.json({ type: 5, data: { flags: EPHEMERAL } });
    void execute(interaction).then((message) => postFollowup(interaction, message)).catch((error) => logger.warn(`[discord-bot] ${error.message}`));
  };
  const registerCommands = async () => {
    const c = cfg();
    if (!c.botToken || !id(c.applicationId) || !id(c.guildId)) throw new Error('Bot token, application ID, and guild ID are required.');
    const response = await fetchFn(`${API}/applications/${c.applicationId}/guilds/${c.guildId}/commands`, { method: 'PUT', redirect: 'error', headers: { Authorization: `Bot ${c.botToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(DISCORD_BOT_COMMANDS), signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Discord command registration failed with HTTP ${response.status}`);
    return response.json();
  };
  const sendAlert = async (content) => {
    const c = cfg();
    if (!c.botToken || !id(c.alertChannelId) || now() - lastAlertAt < 1000) return false;
    lastAlertAt = now();
    const response = await fetchFn(`${API}/channels/${c.alertChannelId}/messages`, { method: 'POST', redirect: 'error', headers: { Authorization: `Bot ${c.botToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: clean(content), allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(8000) });
    return response.ok;
  };
  return { handle, registerCommands, sendAlert, execute, handleTextMessage, sendChannelMessage };
}

export function normalizeDiscordRoles(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Command role configuration must be an object.');
  const out = {};
  for (const c of DISCORD_BOT_COMMANDS) {
    const roles = value[c.name] ?? [];
    if (!Array.isArray(roles) || roles.length > 50 || roles.some((x) => !id(x))) throw new Error(`Invalid role IDs for ${c.name}.`);
    out[c.name] = [...new Set(roles)];
  }
  return out;
}
