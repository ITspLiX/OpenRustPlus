import {eventAnnouncement} from './event-announcement.js';
import path from 'node:path';
import {createTeamStats} from './team-stats.js';
import { env, settings } from './config.js';
import { JsonStore } from './store.js';
import * as auth from './auth.js';
import { Heatmap } from './heatmap.js';
import { RustManager } from './rust.js';
import { Pairing } from './pairing.js';
import {pairingEndpoint} from './companion-client.js';
import { createCommands } from './commands.js';
import { createServer } from './server.js';
import { DEMO_DEVICES, demoBattleMetrics } from './demo.js';
import { MapJob } from './mapjob.js';
import { Polls } from './polls.js';
import { Tracker } from './tracker.js';
import { createSteamProfiles } from './steam-profile.js';
import { migrateTrackedPlayerNotifications } from './settings-migrations.js';
import { tr } from '../public/i18n.js';
import { discordOk, createDiscordSender } from './discord.js';
import { createChatMaster } from './chat-master.js';
import { createDiscordBot } from './discord-bot.js';
import { createDiscordGateway } from './discord-gateway.js';
import { seedDemoBuilders } from './demo-builders.js';

const store = new JsonStore(path.join(env.dataDir, 'app.json'), { servers: [], activeServer: null, wipes: {}, deaths: [], notes: [], bases: [], ships: [], timers: [], audit: [], conveyorFilters: [], polls: { active: null, history: [] } });
if (Object.hasOwn(settings.data, 'botLang')) { delete settings.data.botLang; settings.save(); }
const app = {
  data: store.data,
  save: () => store.save(),
  audit(who, action) { this.data.audit.unshift({ ts: Date.now(), who, action }); this.data.audit.length = Math.min(this.data.audit.length, 300); this.save(); },
};
if (migrateTrackedPlayerNotifications(app.data, settings.data)) { app.save(); settings.save(true); }

auth.bootstrapAdmin();
const heat = new Heatmap();
heat.isOn = () => false; // Farming heatmaps use static spawn rasters; no live tracking is recorded.
const pairing = new Pairing();
const rust = new RustManager({ app, settings, heat, demo: env.demo, getAccountToken: id => pairing.accounts.find(a=>a.id===id)?.config?.rustplus_auth_token });
const polls = new Polls({ app, rust });
const trackedProfiles = createSteamProfiles();
const tracker = new Tracker({ app, rust, token: env.bmToken, fetchFn: env.demo ? demoBattleMetrics() : fetch, intervalMs: env.demo ? 3000 : undefined, steamNickname: trackedProfiles });
tracker.start();
const teamStats=createTeamStats({rust});
let nextStatsRefresh=0,statsRefreshScope='';
rust.on('snapshot',()=>{if(!rust.connected||!rust.s.info?.name)return;const scope=JSON.stringify([rust.s.serverId,rust.s.info.seed]);if(scope===statsRefreshScope&&Date.now()<nextStatsRefresh)return;statsRefreshScope=scope;nextStatsRefresh=Date.now()+600000;void teamStats.get().catch(()=>{});});
const commands = createCommands(app, rust, settings, polls, tracker,teamStats);
const chatMaster = createChatMaster({ redisUrl: env.redisUrl, clusterId: env.chatClusterId, instanceId: env.chatMasterInstanceId, isEligible: () => rust.connected });
void chatMaster.start();
const mapjob = new MapJob({ rust, settings, app });
rust.on('snapshot', () => mapjob.maybeAuto().catch((e) => console.error('[mapjob]', e.message)));

// ---- Discord (nur echte Webhook-URLs, kein SSRF auf interne Adressen) ----
const sendDiscord = createDiscordSender({ getUrl: () => settings.data.discordWebhook });
const discordBot = createDiscordBot({ getConfig: () => ({
  botToken: settings.data.discordBotToken, applicationId: settings.data.discordApplicationId,
  publicKey: settings.data.discordPublicKey, guildId: settings.data.discordGuildId,
  alertChannelId: settings.data.discordAlertChannelId, commandRoles: settings.data.discordCommandRoles, commandPrefix: settings.data.prefix,
}), rust });
const discordGateway = createDiscordGateway({ getConfig: () => ({ botToken: settings.data.discordBotToken, guildId: settings.data.discordGuildId, commandPrefix: settings.data.prefix }), bot: discordBot });
void discordGateway.start();

// ---- Ereignisse -> Teamchat / Clan-Chat / Discord ----
rust.on('event', (e) => {
  if (!chatMaster.isMaster()) return;
  const message = `${settings.data.botTag} ${e.text}`.trim();
  if (e.kind === 'daynight' && e.phase === 'night' && rust.connected && rust.s.clan) {
    void rust.sendClanChat(message).catch(error => console.warn('[clan nightfall]', error.message));
  }
  const a = eventAnnouncement(e, settings.data.announce); if (!a) return;
  const name = rust.s.info?.name || 'Rust';
  if (a.chat && rust.connected) rust.sendChat(message);
  if (a.discord) {
    const alert = `${name} — ${e.text}`;
    if (settings.data.discordBotToken && settings.data.discordAlertChannelId) void discordBot.sendAlert(alert).catch((error) => console.warn('[discord-bot]', error.message));
    else void sendDiscord(alert);
  }
});
rust.on('chat', (m) => { if (chatMaster.isMaster()) commands.handle(m).catch((e) => console.error('[cmd]', e.message)); });
rust.on('clanchat', (m) => { if (chatMaster.isMaster()) commands.handle(m, 'clan').catch((e) => console.error('[clan cmd]', e.message)); });

// ---- Timer & Umfragen ----
setInterval(() => { try { polls.tick(); } catch (e) { console.error('[poll]', e.message); } }, 2000);
setInterval(() => {
  const now = Date.now(); const due = app.data.timers.filter((t) => t.endsAt <= now);
  if (!due.length) return;
  app.data.timers = app.data.timers.filter((t) => t.endsAt > now); app.save();
  for (const t of due) rust.event('timer', tr('Timer „{name}“ ist abgelaufen (von {by})', { name: t.name, by: t.by }));
}, 5000);

// ---- Pairing-Push (Server, Geräte, Alarme) ----
pairing.on('push', async ({ accountId, accountLabel, body, title, message }) => {
  try {
    if (body.type === 'server') {
      const sv = rust.upsertServer({ ...pairingEndpoint(body), playerId: body.playerId, playerToken: body.playerToken, name: body.name, accountId, accountLabel });
      console.log(`[pairing] Server gekoppelt: ${sv.name} (Konto: ${accountLabel})`);
      if (settings.data.autoSwitchOnPair || !rust.s.serverId) await rust.connect(sv.id);
      else rust.emit('status');
    } else if (body.type === 'entity') {
      const endpoint=pairingEndpoint(body);
      const sv = app.data.servers.find((x) => x.ip === endpoint.ip && String(x.port) === String(endpoint.port) && String(x.playerId) === String(body.playerId));
      if (!sv) return;
      const d = rust.upsertDevice(sv, { entityId: body.entityId, name: body.entityName, type: body.entityType });
      if (rust.s.serverId === sv.id) { await rust.refreshDevice(d); rust.emit('snapshot'); }
    } else if (body.type === 'alarm') {
      const text = [title, message].filter(Boolean).join(' – ') || tr('Smart Alarm ausgelöst');
      rust.alarm(text, text);
    }
  } catch (e) { console.error('[pairing]', e.message); }
});
if (pairing.hasConfig()) pairing.start();

// ---- Start ----
const server = createServer({ app, rust, heat, settings, pairing, commands, tracker, teamStats, discordOk, discordBot, discordGateway, sendDiscord, getDiscordStatus: () => sendDiscord.status(), getDiscordGatewayStatus: () => discordGateway.getStatus(), getChatMasterStatus: () => chatMaster.status(), mapjob, polls });
server.listen(env.port, () => console.log(`[server] läuft auf Port ${env.port}${env.demo ? ' (DEMO_MODE)' : ''}`));

if (env.demo) {
  let demoServer = app.data.servers.find((server) => server.ip === 'demo');
  if (!demoServer) demoServer = rust.upsertServer({ ip: 'demo', port: 0, playerId: '76561198000000001', playerToken: '0', name: 'DEMO' });
  for (const d of DEMO_DEVICES) rust.upsertDevice(demoServer, { ...d, type: ({ switch: 1, alarm: 2, storage: 3 })[d.type] });
  // Demo mode must always reconnect to its simulated server after a restart,
  // even when a previous admin action left activeServer empty or stale.
  app.data.activeServer = demoServer.id;
  const demoOwner = auth.listUsers().find((user) => user.role === 'admin')?.username || env.adminUser;
  seedDemoBuilders(app.data, demoServer, demoOwner);
  app.save();
}
if (app.data.activeServer && app.data.servers.some((s) => s.id === app.data.activeServer)) {
  rust.connect(app.data.activeServer).catch((e) => rust.fail(e));
}

setInterval(() => { if (heat.isOn()) heat.save(); }, 30000);
let stopping = false;
const bye = async () => { if (stopping) return; stopping = true; discordGateway.stop(); await chatMaster.stop(); heat.save(); store.save(true); settings.save(true); process.exit(0); };
process.on('SIGTERM', bye); process.on('SIGINT', bye);
process.on('unhandledRejection', (e) => console.error('[unhandled]', e?.message || e));
