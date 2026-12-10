import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { JsonStore } from './store.js';

export const env = {
  port: Number(process.env.PORT || 8080),
  dataDir: process.env.DATA_DIR || path.resolve('data'),
  adminUser: process.env.ADMIN_USER || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  demo: process.env.DEMO_MODE === '1',
  defaultPrefix: process.env.COMMAND_PREFIX || '!',
  secureCookie: process.env.COOKIE_SECURE === '1', // auf 1 setzen, wenn hinter HTTPS-Reverse-Proxy
  publicUrl: process.env.PUBLIC_URL || '',
  discordClientId: process.env.DISCORD_CLIENT_ID || '',
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET || '',
  steamWebApiKey: process.env.STEAM_WEB_API_KEY || '',
  rustmapsApiKey: process.env.RUSTMAPS_API_KEY || '',
  bmToken: process.env.BATTLEMETRICS_TOKEN || '',   // optional: höheres Limit für das Spieler-Tracking
  redisUrl: process.env.REDIS_URL || '',             // gemeinsamer Chat-Master für mehrere OpenRustPlus-Instanzen
  chatClusterId: /^[\w.-]{1,64}$/.test(process.env.CHAT_CLUSTER_ID || 'default') ? (process.env.CHAT_CLUSTER_ID || 'default') : 'default',
  chatMasterInstanceId: process.env.CHAT_MASTER_INSTANCE_ID || undefined,
};

fs.mkdirSync(env.dataDir, { recursive: true });

export function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const f = path.join(env.dataDir, '.secret');
  try { return fs.readFileSync(f, 'utf8'); } catch {
    const s = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(f, s, { mode: 0o600 });
    return s;
  }
}

export const DEFAULT_SETTINGS = {
  prefix: env.defaultPrefix,
  botTag: '[Bot]',
  commandsEnabled: true,
  disabledCommands: [],
  switchCommandsLeaderOnly: false,
  pollIntervalMs: 3000,
  afkMinutes: 5,
  heatmapRecording: true,
  heatmapSampleSeconds: 5,
  discordWebhook: '',
  discordBotToken: '',
  discordApplicationId: '',
  discordPublicKey: '',
  discordGuildId: '',
  discordAlertChannelId: '',
  discordCommandRoles: { rust_status: [], rust_events: [], rust_devices: [], rust_chat: [], rust_switch: [] },
  autoSwitchOnPair: true,
  rustmapsApiKey: '',   // RustMaps-API-Key (wird nie an den Browser gesendet)
  steamWebApiKey: '',
  rustmapsAuto: true,   // Karte beim Verbinden automatisch von RustMaps laden
  // Pro Ereignis: in Teamchat posten / an Discord senden
  announce: {
    cargo:     { chat: true,  discord: false },
    heli:      { chat: true,  discord: false },
    ch47:      { chat: true,  discord: false },
    crate:     { chat: false, discord: false },
    explosion: { chat: false, discord: false },
    death:     { chat: false, discord: false },
    online:    { chat: false, discord: false },
    alarm:     { chat: true,  discord: true  },
    timer:     { chat: true,  discord: false },
    poll:      { chat: true,  discord: false },
    track:     { chat: true,  discord: true  },
    daynight:  { chat: false, discord: false },
    nightfall: { chat: false, discord: false },
  },
};

export const settings = new JsonStore(path.join(env.dataDir, 'settings.json'), DEFAULT_SETTINGS);

export function validatePrefix(p) {
  return typeof p === 'string' && p.length >= 1 && p.length <= 3 && !/\s/.test(p) && !p.startsWith('/');
}
