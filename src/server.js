import {CONVEYOR_CONTAINERS} from '../public/conveyor-containers.js';
import {createServerRoster} from './server-roster.js';
import {createPlayerHistory} from './player-history.js';
import {parseRecentPlayers} from '../public/recent-players.js';
import {createRecentSync} from './recent-sync.js';
import {trackedSteamPresence} from './steam-presence.js';
import {createDiscordLogin} from './discord-login.js';
import {conveyorItems,conveyorItemById,conveyorItemByShort} from './conveyor-items.js';
import {normalizeConveyorRules,gameConveyorFilter} from '../public/conveyor-format.js';
import { checkPlanRevision } from './plan-revision.js';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { JsonStore } from './store.js';
import { getUserPreferences, setUserPreferences } from './preferences.js';
import { publicSettings } from './public-settings.js';
import { createImportCodes, validImportedConfig } from './account-import.js';
import { createMapSyncCodes } from './map-sync-codes.js';
import { WebSocketServer } from 'ws';
import * as auth from './auth.js';
import { HEAT_CATS } from './heatmap.js';
import { validatePrefix, DEFAULT_SETTINGS, env } from './config.js';
import { findItemIds, itemName, itemShort, iconFor, refreshItems, itemCount } from './items.js';
import { saveResources, loadResources, deleteResources, CAT_LABELS } from './mapfile.js';
import { saveMapImage, loadMapImage, deleteMapImage } from './map-renderer.js';
import { processMapFile } from './map-processing.js';
import { calloutScope, validateCalloutPosition } from './callout-positions.js';
import { TError } from '../public/i18n.js';
import { BASE_LIMITS, imageExtension, validateBaseInput } from './bases.js';
import { applyBasePlanOperation, emptyBasePlan, validateBasePlan } from './base-plan.js';
import { applyShipPlanOperation, emptyShipPlan, SHIP_LIMITS, simulateShip, validateShipPlan } from './ship-plan.js';
import { normalizeDiscordRoles } from './discord-bot.js';
import { normalizeBaseAvatar } from './base-presence.js';
import { createSteamLinker, steamOrigin, STEAM_ID } from './steam-link.js';
import { acceptBuilderInvite, createBuilderInvite, listBuilderInvites, removeBuilderInvite, cancelBuilderInvitesForUser } from './builder-invites.js';
import { createSteamFriends } from './steam-friends.js';
import { createSteamProfiles } from './steam-profile.js';
import { fetchMapRender, fetchMapRenderImage } from './rustmaps.js';
import { validateMapFilename, resourcesMatchServer } from './map-identity.js';
import { issueSessionInvite, acceptSessionInvite, revokeSessionInvite } from './session-invites.js';
import { createConnectDownload } from './connect-download.js';
import { baseMapMismatch } from '../public/base-map-identity.js';
import { adminUserView } from './admin-user-view.js';
import {createTeamStats} from './team-stats.js';
import {createAudioLinks} from './audio-links.js';

const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const bad = (msg, code = 400) => Object.assign(new Error(msg), { code });
const errBody = (e) => (e instanceof TError ? { error: e.message, key: e.key, vars: e.vars } : { error: e.message }); // key/vars: Weboberfläche übersetzt selbst

export function createServer({ app, rust, heat, settings, pairing, commands, tracker, roster, teamStats, discordOk, discordBot, discordGateway, sendDiscord = async () => false, getDiscordStatus = () => ({ state: 'idle', updatedAt: 0 }), getDiscordGatewayStatus = () => ({ state: 'not_configured' }), getChatMasterStatus = () => ({ mode: 'standalone', state: 'standalone', isMaster: true }), mapjob, polls, steamFriendsClient }) {
  roster ||= createServerRoster({app,rust,demo:env.demo});
  const playerHistory=createPlayerHistory({roster});
  const recentSync=createRecentSync({app,rust,getUser:username=>auth.listUsers().find(user=>user.username===username)});
  teamStats ||= createTeamStats({rust});
  app.data.bases ||= [];
  app.data.ships ||= [];
  if (!Array.isArray(app.data.conveyorFilters)) app.data.conveyorFilters = [];
  const baseFiles = path.resolve(env.dataDir, 'base-images');
  const preferences = new JsonStore(path.join(env.dataDir, 'user-preferences.json'), { users: {} });
  const calloutPositions = new JsonStore(path.join(env.dataDir, 'callout-positions.json'), { scopes: {} });
  const importCodes = createImportCodes();
  const mapSyncCodes = createMapSyncCodes();
  const audioLinks=createAudioLinks();
  const steamLinker = createSteamLinker();
  const steamNickname = createSteamProfiles();
  const rustmapsKey = () => env.rustmapsApiKey || settings.data.rustmapsApiKey || '';
  const steamKey = () => env.steamWebApiKey || settings.data.steamWebApiKey || '';
  const discordConfig=()=>({clientId:env.discordClientId||settings.data.discordOAuthClientId||'',clientSecret:env.discordClientSecret||settings.data.discordOAuthClientSecret||''});
  const discordLogin=createDiscordLogin({config:discordConfig});
  const steamFriends = steamFriendsClient || createSteamFriends({ getKey: steamKey });
  const importAttempts = new Map();
  const web = express();
  web.disable('x-powered-by');
  web.set('trust proxy', 'loopback, linklocal, uniquelocal, 100.64.0.0/10');
  web.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob: https://steamstatic.com https://*.steamstatic.com; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; frame-ancestors 'none'");
    if (req.path === '/genetics.html' || req.path.startsWith('/vendor/genetics-ocr/')) {
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' data: blob: https://steamstatic.com https://*.steamstatic.com; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; frame-ancestors 'none'");
    }
    next();
  });
  if (discordBot) web.post('/api/discord/interactions', express.raw({ type: 'application/json', limit: '1mb' }), discordBot.handle);
  web.use(express.json({ limit: '1mb' }));

  const sameOrigin = (req) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };
  const publicDevice = (d) => ({ ...d, pending: rust.isSwitchPending?.(d.entityId) || false });
  const trackedPlayers = () => (tracker?.list || []).map(({ steamId, name, online, addedAt }) => ({ steamId, name, online: !!online, addedAt }));
  const sendsAs = () => { const sv = rust.server; return sv ? rust.s.team.members.find((m) => m.steamId === String(sv.playerId))?.name || null : null; };
  const statusObj = () => ({ state: rust.s.status, error: rust.s.error, serverId: rust.s.serverId, sendsAs: sendsAs(), account: rust.server?.accountLabel || null });
  const srvList = () => app.data.servers.map(({ id, name, ip, port, accountLabel }) => ({ id, name, ip, port, account: accountLabel || null }));
  const resKey = () => rust.server ? `${rust.server.ip}_${rust.server.port}` : null;
  const activeBases = () => app.data.bases.filter((b) => b.serverId === rust.s.serverId);
  const mayEditBase = (base, account) => account?.role === 'admin' || base.createdBy === account?.username || (base.builderEditors || []).includes(account?.username);
  const activeShips = () => app.data.ships.filter((s) => s.serverId === rust.s.serverId);
  const findShip = (id) => activeShips().find((s) => s.id === id);
  const mayEditShip = (ship, account) => account?.role === 'admin' || ship.createdBy === account?.username || (ship.builderEditors || []).includes(account?.username);
  const shipDrivers = new Map();
  const mapInfo = () => rust.s.status === 'connected' && rust.s.map ? { ...rust.s.map, version: rust.s.mapVersion } : null;
  const snapshot = (me) => ({
    t: 'snap', me, status: statusObj(), servers: srvList(), cameras: rust.server?.cameras || [], bases: activeBases(), ships: activeShips(),
    info: rust.s.info, map: mapInfo(), time: rust.s.time, timeUpdatedAt: rust.s.timeUpdatedAt, team: rust.s.team, markers: rust.s.markers, shops: rust.s.shops, cargoDock: rust.s.cargoDock, oilRigTimers: rust.s.oilRigTimers,
    devices: rust.devices.map(publicDevice), tracked: trackedPlayers(), events: rust.s.events, deaths: app.data.deaths.slice(0, 50), notes: app.data.notes,
    chat: rust.s.chat.slice(-50), settings: { prefix: settings.data.prefix, botTag: settings.data.botTag, afkMinutes: settings.data.afkMinutes },
    cats: HEAT_CATS, demo: env.demo, items: itemCount(),
    polls: polls.view(), clan: rust.clanView(), clanChat: rust.s.clanChat.slice(-50),
  });

  // ---------- Auth ----------
  const user = (req) => auth.readToken(auth.cookieFrom(req.headers.cookie));
  const need = (min) => (req, res, next) => {
    const u = user(req);
    if (!u) return res.status(401).json({ error: 'Nicht angemeldet' });
    if (!auth.roleAtLeast(u, min)) return res.status(403).json({ error: 'Keine Berechtigung' });
    if (u.mustChangePassword && !['/api/me', '/api/me/password'].includes(req.path)) return res.status(403).json({ error: 'Set a permanent password to continue.' });
    if (req.method !== 'GET' && !sameOrigin(req)) return res.status(403).json({ error: 'Origin nicht erlaubt' });
    req.user = u; next();
  };
  const wrap = (fn) => async (req, res) => {
    try { res.json((await fn(req, res)) ?? { ok: true }); } catch (e) { res.status(e.code || 400).json(errBody(e)); }
  };

  web.get('/health', (req, res) => res.json({ ok: true, rust: rust.s.status }));
  web.post('/api/audio/link-code',need('admin'),wrap(req=>audioLinks.issue(req.user,rust)));
  web.post('/api/audio/events',wrap(req=>audioLinks.receive(req.headers.authorization?.replace(/^Bearer /,''),req.body,rust,username=>auth.listUsers().find(user=>user.username===username))));
  web.post('/api/login', (req, res) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Origin nicht erlaubt' });
    if (auth.loginBlocked(req.ip)) return res.status(429).json({ error: 'Zu viele Versuche – bitte 10 Minuten warten' });
    const u = auth.login(req.body?.username, req.body?.password);
    if (!u) { auth.loginFailed(req.ip); return res.status(401).json({ error: 'Login fehlgeschlagen' }); }
    auth.loginOk(req.ip); auth.setCookie(res, auth.makeToken(u));
    res.json({ username: u.username, role: u.role, mustChangePassword: !!u.mustChangePassword });
  });
  web.post('/api/logout', (req, res) => { auth.clearCookie(res); res.json({ ok: true }); });
  web.get('/api/me', need('viewer'), wrap(async (req) => ({ ...req.user, displayName: await steamNickname(req.user.steamId) || req.user.discordName || req.user.username })));
  web.get('/api/team/connect', need('viewer'), wrap(() => ({ users: auth.listUsers().filter(u => ['member','admin'].includes(u.role) && (app.data.steamConnectDevices || []).some(d => d.owner === u.username && d.expiresAt > Date.now())).map(u => ({ steamId: u.steamId, name: rust.s.team.members.find(m => m.steamId === u.steamId)?.name || u.username, lastSync: app.data.recentSteamProfiles?.[u.username]?.syncedAt || null })) })));
  web.get('/api/team/stats', need('viewer'), wrap(req => teamStats.get(req.query.range || 'wipe')));
  web.get('/api/tracked', need('viewer'), wrap(() => ({ players: trackedPlayers() })));
  web.get('/api/server-players',need('viewer'),wrap(async()=>({...await roster.get(),target:roster.target(),serverId:rust.s.serverId||'',serverName:rust.s.info?.name||'Rust server'})));
  web.get('/api/server-players/history',need('viewer'),wrap(req=>playerHistory.get(String(req.query.name||'').slice(0,128))));
  web.get('/api/steam-watch',need('viewer'),wrap(()=>({players:trackedSteamPresence({app,rust,target:roster.target()})})));
  web.get('/api/steam-recent/watch-targets',wrap(req=>{recentSync.authorize(req.headers.authorization?.replace(/^Bearer /,''));return {steamIds:(app.data.steamWatch||[]).map(player=>player.steamId)};}));
  web.get('/api/steam-recent',need('viewer'),wrap(req=>recentSync.list(req.user)));
  const recentPairLimits=new Map();
  web.post('/api/steam-recent/pair/start',wrap(req=>{const at=Date.now(),previous=recentPairLimits.get(req.ip);if(previous&&at-previous<10000)throw new Error('Wait ten seconds before reconnecting.');if(recentPairLimits.size>1000)recentPairLimits.clear();recentPairLimits.set(req.ip,at);return recentSync.startPair();}));
  web.post('/api/steam-recent/pair/approve',need('member'),wrap(req=>recentSync.approvePair(req.body?.id,req.user)));
  web.post('/api/steam-recent/pair/poll',wrap(req=>recentSync.pollPair(req.body?.id,req.body?.secret)));
  web.get('/api/steam-recent/devices',need('member'),wrap(req=>({devices:recentSync.devices(req.user)})));
  web.delete('/api/steam-recent/devices/:id',need('member'),wrap(req=>recentSync.revoke(req.params.id,req.user)));
  web.get('/api/steam-recent/client-package',async(req,res)=>{try{recentSync.authorize(req.headers.authorization?.replace(/^Bearer /,''));res.setHeader('Cache-Control','no-store');const digest=(await fs.readFile(path.join(PUB,'tools','OpenRustPlus-Connect.zip.sha256'),'utf8')).split(/\s/)[0];res.setHeader('X-Content-SHA256',digest);res.sendFile(path.join(PUB,'tools','OpenRustPlus-Connect.zip'));}catch(error){res.status(401).json({error:error.message});}});
  web.get('/api/steam-recent/client-version',async(req,res)=>{try{recentSync.authorize(req.headers.authorization?.replace(/^Bearer /,''));res.setHeader('Cache-Control','no-store');res.json(JSON.parse(await fs.readFile(path.join(PUB,'tools','connect-version.json'),'utf8')));}catch(error){res.status(401).json({error:error.message});}});
  web.post('/api/steam-recent/sync-code',need('member'),wrap(req=>recentSync.issue(req.user)));
  web.post('/api/steam-recent/upload',wrap(req=>recentSync.receive(req.headers.authorization?.replace(/^Bearer /,''),req.body)));
  web.post('/api/steam-watch',need('member'),wrap(async req=>{
    const row=parseRecentPlayers(JSON.stringify({format:'orp-steam-recent-players',version:1,players:[{...req.body,appId:252490}]}))[0];
    if(!row)throw new Error('Choose a valid Steam profile from the recent-player list.');
    app.data.steamWatch||=[];const previous=app.data.steamWatch.find(player=>player.steamId===row.steamId);
    const profile=await steamNickname(row.steamId);const entry={...row,name:profile||row.name,addedAt:previous?.addedAt||Date.now(),presence:'unknown',source:'Steam recent-player import'};
    if(!previous&&app.data.steamWatch.length>=100)throw new Error('Up to 100 Steam profiles can be watched.');
    app.data.steamWatch=app.data.steamWatch.filter(player=>player.steamId!==row.steamId);app.data.steamWatch.push(entry);app.save();return {players:app.data.steamWatch};
  }));
  web.delete('/api/steam-watch/:id',need('member'),wrap(req=>{app.data.steamWatch=(app.data.steamWatch||[]).filter(player=>player.steamId!==req.params.id);app.save();return {players:app.data.steamWatch};}));
  web.put('/api/server-players/target',need('admin'),wrap(req=>{if(req.body?.serverId!==rust.s.serverId)throw bad('The active server changed. Refresh before configuring queries.');roster.configure(req.body);return {ok:true,target:roster.target()};}));
  web.post('/api/server-players/track',need('member'),wrap(async req=>({tracked:await roster.track(String(req.body?.key||''))})));
  web.delete('/api/server-players/track/:key',need('member'),wrap(req=>({tracked:roster.untrack(req.params.key)})));
  web.post('/api/tracked', need('member'), wrap(async (req) => {
    if (!tracker) throw bad('Player tracking is unavailable.');
    if (!rust.connected) throw bad('Connect to a Rust server before tracking players.');
    const player = await tracker.add(req.body?.steamId, req.user.displayName || req.user.username);
    app.audit?.(req.user.username, `Tracked player ${player.name} added`);
    const players = trackedPlayers(); broadcast({ t: 'tracked', players });
    return { player: players.find((item) => item.steamId === player.steamId), players };
  }));
  web.delete('/api/tracked/:steamId', need('member'), wrap((req) => {
    if (!tracker) throw bad('Player tracking is unavailable.');
    if (!/^7656119\d{10}$/.test(req.params.steamId)) throw bad('Invalid Steam ID.');
    const removed = tracker.remove(req.params.steamId);
    app.audit?.(req.user.username, `Tracked player ${removed.name} removed`);
    const players = trackedPlayers(); broadcast({ t: 'tracked', players });
    return { removed: removed.steamId, players };
  }));
  const steamOriginFor = (req) => steamOrigin(env.publicUrl, req.headers.host);
  const connectDownload = createConnectDownload(path.join(PUB, 'tools', 'OpenRustPlus-Connect.zip'));
  const installerDownload = createConnectDownload(path.join(PUB, 'tools', 'OpenRustPlus-Setup.exe'), true);
  // The archive contains a public URL only; account import codes remain admin-only.
  web.get('/api/connect/download', need('viewer'), async (req, res) => {
    try {
      const installer = req.query.format === 'installer';
      const archive = await (installer ? installerDownload : connectDownload)(steamOriginFor(req));
      res.setHeader('Cache-Control', 'private, no-store');
      const checksum = req.query.checksum === '1';
      const name = installer ? 'OpenRustPlus-Setup.exe' : 'OpenRustPlus-Connect.zip';
      res.attachment(`${name}${checksum ? '.sha256' : ''}`);
      res.type(checksum ? 'text/plain' : installer ? 'application/octet-stream' : 'application/zip');
      res.send(checksum ? `${archive.checksum}  ${name}\n` : archive.body);
    } catch (e) {
      res.status(e.code === 'ENOENT' ? 503 : 400).json({ error: e.code === 'ENOENT' ? 'Connect download unavailable. Build the Windows Connect bundle first.' : 'Could not prepare Connect download. Check the public application URL and bundle.' });
    }
  });
  web.get('/api/session-invites', need('admin'), wrap(() => ({ invitations: (app.data.sessionInvites || [])
    .filter((invite) => invite.expiresAt > Date.now() && auth.listUsers().some((u) => u.username === invite.invitedBy && u.role === 'admin'))
    .map(({ id, invitedBy, expiresAt }) => ({ id, invitedBy, expiresAt })) })));
  web.post('/api/session-invites', need('admin'), wrap((req) => {
    const origin = steamOriginFor(req), ticket = issueSessionInvite(app.data, req.user);
    app.save();
    return { id: ticket.id, url: `${origin}/#invite=${ticket.code}`, expiresAt: ticket.expiresAt };
  }));
  web.delete('/api/session-invites/:id', need('admin'), wrap((req) => {
    revokeSessionInvite(app.data, req.params.id, req.user); app.save();
  }));
  web.post('/api/session-invites/accept', need('viewer'), wrap((req) => {
    const role = acceptSessionInvite(app.data, req.body?.code, req.user, auth.listUsers());
    if (role !== req.user.role) auth.setRole(req.user.username, role);
    app.save(); app.audit(req.user.username, 'Joined dashboard by invitation');
    return { role };
  }));
  web.post('/api/login/steam/start', wrap((req, res) => {
    if (!sameOrigin(req)) throw bad('Invalid request origin.');
    if (auth.loginBlocked(req.ip)) throw bad('Too many login attempts. Try again later.');
    auth.loginFailed(req.ip);
    const origin = steamOriginFor(req), browser = randomUUID();
    const url = steamLinker.begin({ username: browser, sessionToken: browser, origin, callbackPath: '/api/login/steam/callback' });
    res.setHeader('Set-Cookie', `orp_steam_login=${browser}; HttpOnly; SameSite=Lax; Path=/api/login/steam; Max-Age=600${env.secureCookie ? '; Secure' : ''}`);
    return { url };
  }));
  web.get('/api/login/discord/status',(req,res)=>res.json({configured:discordLogin.configured()}));
  const beginDiscord=(req,res,account)=>{if(!sameOrigin(req))throw new Error('Invalid request origin.');if(auth.loginBlocked(req.ip))throw new Error('Too many login attempts. Try later.');auth.loginFailed(req.ip);const browser=randomUUID();const url=discordLogin.begin({origin:steamOriginFor(req),browser,username:account?.username||null,session:account?auth.cookieFrom(req.headers.cookie):''});res.setHeader('Set-Cookie',`orp_discord_login=${browser}; HttpOnly; SameSite=Lax; Path=/api/login/discord; Max-Age=600${env.secureCookie?'; Secure':''}`);return {url};};
  web.post('/api/login/discord/start',wrap((req,res)=>{if(user(req))throw new Error('Use Account to link Discord while signed in.');return beginDiscord(req,res,null);}));
  web.post('/api/me/discord/start',need('viewer'),wrap((req,res)=>beginDiscord(req,res,req.user)));
  web.get('/api/login/discord/callback',async(req,res)=>{res.setHeader('Cache-Control','no-store');const account=user(req);try{const profile=await discordLogin.finish(new URL(req.originalUrl,'http://localhost').searchParams,{origin:steamOriginFor(req),browser:auth.cookieFrom(req.headers.cookie,'orp_discord_login'),username:account?.username||null,session:account?auth.cookieFrom(req.headers.cookie):''});if(account)auth.linkDiscordAccount(account.username,profile);else{const matched=auth.loginWithDiscord(profile);auth.setCookie(res,auth.makeToken(matched));}auth.loginOk(req.ip);res.append('Set-Cookie',`orp_discord_login=; HttpOnly; SameSite=Lax; Path=/api/login/discord; Max-Age=0${env.secureCookie?'; Secure':''}`);res.redirect(account?'/account.html?discord=linked':'/');}catch(error){res.redirect((account?'/account.html?':'/?')+'discordError='+encodeURIComponent(error.message));}});
  web.get('/api/me/discord',need('viewer'),wrap(req=>({discordId:req.user.discordId||null,discordName:req.user.discordName||null,configured:discordLogin.configured()})));
  web.delete('/api/me/discord',need('viewer'),wrap(req=>{if(!auth.login(req.user.username,req.body?.password))throw new Error('Your ORP password is incorrect.');auth.unlinkDiscordAccount(req.user.username);return {ok:true};}));
  web.get('/api/settings/discord-login',need('admin'),wrap(req=>({clientId:discordConfig().clientId,secretSet:!!discordConfig().clientSecret,fromEnvironment:!!env.discordClientSecret,redirectUri:steamOriginFor(req)+'/api/login/discord/callback'})));
  web.put('/api/settings/discord-login',need('admin'),wrap(req=>{if(env.discordClientSecret)throw new Error('Discord OAuth is configured in the server environment.');const id=String(req.body?.clientId||'').trim(),secret=String(req.body?.clientSecret||'');if(!/^\d{17,20}$/.test(id))throw new Error('Enter a valid Discord application client ID.');if(secret&&(!/^[A-Za-z0-9_-]{16,256}$/.test(secret)))throw new Error('Enter a valid Discord OAuth client secret.');if(!secret&&!settings.data.discordOAuthClientSecret)throw new Error('Enter the Discord application client secret.');if(settings.data.discordOAuthClientId&&settings.data.discordOAuthClientId!==id&&!secret)throw new Error('Changing the application ID requires its client secret.');settings.data.discordOAuthClientId=id;if(secret)settings.data.discordOAuthClientSecret=secret;settings.save(true);return {configured:discordLogin.configured()};}));
  web.get('/api/login/steam/callback', async (req, res) => {
    try {
      const browser = auth.cookieFrom(req.headers.cookie, 'orp_steam_login');
      if (!browser) throw new Error('Steam login expired. Start again.');
      const params = new URL(req.originalUrl, steamOriginFor(req)).searchParams;
      const steamId = await steamLinker.finish(params, { username: browser, sessionToken: browser, origin: steamOriginFor(req) });
      const account = auth.loginWithSteam(steamId);
      auth.loginOk(req.ip); auth.setCookie(res, auth.makeToken(account));
      res.append('Set-Cookie', `orp_steam_login=; HttpOnly; SameSite=Lax; Path=/api/login/steam; Max-Age=0${env.secureCookie ? '; Secure' : ''}`);
      res.redirect('/');
    } catch { res.redirect('/?steamLoginError=1'); }
  });
  web.get('/api/me/steam', need('viewer'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { steamOriginFor(req); res.json({ steamId: req.user.steamId, available: true, friendsConfigured: !!steamKey() }); }
    catch (error) { res.json({ steamId: req.user.steamId, available: false, friendsConfigured: !!steamKey(), message: error.message }); }
  });
  web.get('/api/team/profiles', need('viewer'), wrap(async (req) => {
    const raw = typeof req.query.ids === 'string' ? req.query.ids.split(',') : [];
    const ids = [...new Set(raw)];
    if (ids.length > 8 || ids.some((id) => !STEAM_ID.test(id))) throw bad('Invalid team profile request.');
    const teamIds = new Set(rust.s.team.members.map((member) => String(member.steamId)));
    if (ids.some((id) => !teamIds.has(id))) throw bad('Only current team members can be looked up.');
    return { profiles: await Promise.all(ids.map(async (steamId) => ({ steamId, ...(await steamNickname.details(steamId) || {}) }))) };
  }));
  web.get('/api/me/steam/friends', need('member'), wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return steamFriends.getCandidates(req.user.steamId, auth.listUsers());
  }));
  web.post('/api/me/steam/start', need('viewer'), wrap((req) => {
    if (req.user.steamId) throw bad('Unlink your current Steam account before linking another one.');
    return { url: steamLinker.begin({ username: req.user.username, sessionToken: auth.cookieFrom(req.headers.cookie), origin: steamOriginFor(req) }) };
  }));
  web.get('/api/me/steam/callback', need('viewer'), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const params = new URL(req.originalUrl, 'http://localhost').searchParams;
      const steamId = await steamLinker.finish(params, { username: req.user.username, sessionToken: auth.cookieFrom(req.headers.cookie), origin: steamOriginFor(req) });
      auth.linkSteamAccount(req.user.username, steamId);
      res.redirect('/account.html?steam=linked');
    } catch (error) { res.redirect(`/account.html?steamError=${encodeURIComponent(error.message)}`); }
  });
  web.delete('/api/me/steam', need('viewer'), wrap((req) => {
    if (!auth.login(req.user.username, req.body?.password)) throw bad('Your OpenRustPlus password is incorrect.', 403);
    auth.unlinkSteamAccount(req.user.username);
    steamFriends.clear();
  }));
  web.get('/api/me/builder-invites', need('viewer'), (req, res) => res.json(listBuilderInvites(app.data, req.user)));
  web.post('/api/builder-invites', need('member'), wrap((req) => {
    const resource = req.body?.kind === 'base' ? activeBases().find((base) => base.id === req.body.resourceId)
      : req.body?.kind === 'ship' ? findShip(req.body.resourceId) : null;
    if (!resource) throw bad('Open the builder on the currently connected Rust server first.');
    const invite = createBuilderInvite(app.data, req.body, req.user, auth.listUsers());
    app.save();
    for (const client of wss.clients) if (client.readyState === 1 && client.user.username === invite.recipient) client.send(JSON.stringify({ t: 'builderInvitation', name: resource.name }));
    return { invite };
  }));
  web.post('/api/me/builder-invites/:id/accept', need('viewer'), wrap((req) => {
    const result = acceptBuilderInvite(app.data, req.params.id, req.user, auth.listUsers());
    app.save();
    broadcast({ t: result.kind === 'base' ? 'baseEditors' : 'shipEditors', [result.kind === 'base' ? 'baseId' : 'shipId']: result.resource.id, editors: result.resource.builderEditors });
    return { href: result.href, available: result.resource.serverId === rust.s.serverId, serverName: result.resource.serverName };
  }));
  web.delete('/api/me/builder-invites/:id', need('viewer'), wrap((req) => { removeBuilderInvite(app.data, req.params.id, req.user); app.save(); }));
  web.post('/api/me/password', need('viewer'), wrap((req) => {
    if (!req.user.mustChangePassword && !auth.login(req.user.username, req.body.old)) throw bad('Altes Passwort falsch');
    auth.setPassword(req.user.username, req.body.new);
  }));
  web.get('/api/preferences', need('viewer'), (req, res) => res.json({ ...getUserPreferences(preferences.data.users, req.user.username), configured: !!preferences.data.users[req.user.username] }));
  web.put('/api/preferences', need('viewer'), wrap((req) => {
    try { setUserPreferences(preferences.data.users, req.user.username, req.body); } catch (e) { throw bad(e.message); }
    preferences.save(true); return preferences.data.users[req.user.username];
  }));

  // ---------- Daten ----------
  let renderCache = null, renderPending = null;
  async function resolveMapRender() {
    const info = rust.s.info ? { ...rust.s.info } : null, serverId = rust.s.serverId, apiKey = rustmapsKey();
    if (env.demo) return { source: 'demo' };
    if (!info || !/procedural/i.test(info.map || '') || !apiKey) return { source: 'rustplus' };
    const identity = JSON.stringify([serverId, info.seed, info.mapSize, info.map]);
    const stillCurrent = () => rustmapsKey() === apiKey && rust.s.serverId === serverId && rust.s.info?.seed === info.seed && rust.s.info?.mapSize === info.mapSize && rust.s.info?.map === info.map;
    if (renderCache?.identity === identity && renderCache.apiKey === apiKey && renderCache.until > Date.now()) return renderCache.result;
    if (renderPending?.identity !== identity || renderPending.apiKey !== apiKey) {
      const pending = { identity, apiKey };
      pending.promise = (async () => {
        let result;
        try { result = { source: 'rustmaps', ...await fetchMapRender({ key: apiKey, size: info.mapSize, seed: info.seed }) }; }
        catch { result = { source: 'rustplus', message: 'RustMaps render unavailable; showing the paired server map.' }; }
        if (!stillCurrent()) return { source: 'rustplus' };
        renderCache = { identity, apiKey, result, until: Date.now() + (result.source === 'rustmaps' ? 300000 : 30000) };
        return result;
      })().finally(() => { if (renderPending === pending) renderPending = null; });
      renderPending = pending;
    }
    const result = await renderPending.promise;
    return stillCurrent() ? result : { source: 'rustplus' };
  }
  web.get('/api/map-render', need('viewer'), wrap(async (req,res) => { res.setHeader('Cache-Control','private, no-store'); return resolveMapRender(); }));
  web.post('/api/rustmaps/check', need('admin'), wrap(async () => {
    if (env.demo) throw bad('RustMaps can only be checked against a connected, real Rust server; demo mode has no paired server.');
    const info = rust.s.info ? { ...rust.s.info } : null, serverId = rust.s.serverId;
    if (rust.s.status !== 'connected' || !serverId || !info) throw bad('Connect the paired Rust server before checking the RustMaps key.');
    if (!/procedural/i.test(info.map || '')) throw bad('The connected server is not using a procedural Rust map.');
    const key = rustmapsKey();
    if (!key) throw bad('Save a RustMaps API key first.');
    const result = await fetchMapRender({ key, size: info.mapSize, seed: info.seed });
    const identity = JSON.stringify([serverId, info.seed, info.mapSize, info.map]);
    if (rustmapsKey() !== key || rust.s.serverId !== serverId || rust.s.info?.seed !== info.seed || rust.s.info?.mapSize !== info.mapSize || rust.s.info?.map !== info.map) throw bad('The active Rust server changed during the RustMaps check. Try again.');
    renderCache = { identity, apiKey: key, result: { source: 'rustmaps', ...result }, until: Date.now() + 300000 };
    return { ok: true, size: info.mapSize, seed: info.seed };
  }));
  let renderImageCache;
  const renderImageScope = () => JSON.stringify([rust.s.serverId,rust.s.info?.seed,rust.s.info?.mapSize,rust.s.info?.map,rustmapsKey()]);
  web.get('/api/map-render/image', need('viewer'), async (req,res) => {
    res.setHeader('Cache-Control','private, no-store');
    const scope=renderImageScope();
    try {
      const render=await resolveMapRender();
      if(render.source!=='rustmaps'||scope!==renderImageScope()) return res.status(404).end();
      const key=scope+render.imageUrl;
      if(renderImageCache?.key!==key||renderImageCache.until<Date.now()) {
        const entry={key,until:Date.now()+300000,promise:fetchMapRenderImage(render.imageUrl)};
        entry.promise.catch(()=>{entry.until=Date.now()+30000;});renderImageCache=entry;
      }
      const image=await renderImageCache.promise;
      if(scope!==renderImageScope()) return res.status(409).end();
      res.type(image.mime);res.end(image.bytes);
    } catch { res.status(502).end(); }
  });
  web.get('/api/map', need('viewer'), (req, res) => {
    if (rust.s.status !== 'connected' || !rust.s.mapImg) return res.status(404).end();
    res.setHeader('Content-Type', rust.s.mapMime);
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.end(rust.s.mapImg);
  });
  web.get('/api/heatmap', need('viewer'), (req, res) => {
    const cats = String(req.query.cats || '').split(',').filter((c) => HEAT_CATS.includes(c));
    res.json(heat.query(cats, String(req.query.who || 'all'), Math.min(Number(req.query.hours) || 0, 24 * 60)));
  });
  web.get('/api/commands', need('viewer'), (req, res) => res.json(commands.list()));

  // ---------- Geräte ----------
  const dev = (req) => { const d = rust.devices.find((x) => x.entityId === Number(req.params.id)); if (!d) throw bad('Gerät unbekannt', 404); return d; };
  web.post('/api/devices/:id/set', need('member'), wrap(async (req) => {
    if (typeof req.body?.value !== 'boolean') throw new Error('Switch value must be true or false.');
    const d = await rust.setSwitch(req.params.id, req.body.value);
    app.audit(req.user.username, `${d.name} -> ${d.value ? 'an' : 'aus'}`);
  }));
  web.post('/api/devices', need('member'), wrap((req) => {
    const sv = rust.server; if (!sv) throw bad('Kein Server aktiv');
    const id = Number(req.body.entityId); if (!Number.isInteger(id) || id <= 0) throw bad('Ungültige Entity-ID');
    const d = rust.upsertDevice(sv, { entityId: id, name: String(req.body.name || '').slice(0, 40), type: req.body.type === 'alarm' ? 2 : req.body.type === 'storage' ? 3 : 1 });
    rust.refreshDevice(d);
  }));
  web.patch('/api/devices/:id', need('member'), wrap((req) => {
    const d = dev(req); const b = req.body;
    if (typeof b.name === 'string' && b.name.trim()) d.name = b.name.trim().slice(0, 40);
    if (typeof b.group === 'string') d.group = b.group.trim().slice(0, 30);
    if (typeof b.cmd === 'string') d.cmd = b.cmd.trim().slice(0, 30);
    if (typeof b.chat === 'boolean') d.chat = b.chat;
    if ('x' in b) { d.x = b.x === null ? null : Number(b.x); d.y = b.y === null ? null : Number(b.y); }
    app.save(); rust.emit('device', d);
  }));
  web.delete('/api/devices/:id', need('admin'), wrap((req) => {
    const d = dev(req); rust.server.devices = rust.server.devices.filter((x) => x !== d); app.save(); rust.emit('snapshot');
  }));


  // ---------- Shops, Icons, Items ----------
  web.get('/api/items/search', need('viewer'), (req, res) => {
    const query = String(req.query.q || '').trim();
    if (query.length < 2 || query.length > 80) return res.json({ results: [] });
    const results = [...findItemIds(query)].slice(0, 30).map((id) => ({ id, name: itemName(id), short: itemShort(id) }));
    res.json({ results });
  });
  // ---------- Shared Industrial Conveyor filter configurations ----------
  const conveyorContainers = new Map(CONVEYOR_CONTAINERS.map(([id,name,slots])=>[id,[name,slots]]));
  const conveyorCategories = new Set(['Weapons', 'Construction', 'Items', 'Resources', 'Clothing', 'Tools', 'Medical', 'Food', 'Ammo', 'Traps', 'Other', 'Components', 'Electrical', 'Fun']);
  const validateConveyorFilter = (input, previous = null) => {
    const body = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    const name = String(body.name || '').trim();
    if (!name || name.length > 64 || /[\u0000-\u001f\u007f]/.test(name)) throw bad('Filter name must be 1–64 characters.');
    const container = String(body.container || '');
    if (!conveyorContainers.has(container)) throw bad('Choose a valid output container.');
    const defaultSlots = conveyorContainers.get(container)[1];
    const slots = Number(body.slots ?? defaultSlots);
    if (!Number.isInteger(slots) || slots < 1 || slots > 300) throw bad('Container capacity must be between 1 and 300 slots.');
    const collection = String(body.collection || '').trim();
    const description = String(body.description || '').trim();
    if (collection.length > 80 || /[\u0000-\u001f\u007f]/.test(collection) || description.length > 300) throw bad('Collection paths are limited to 80 characters and notes to 300.');
    const sourceCategories = Array.isArray(body.categories) ? body.categories : [];
    if (sourceCategories.length > 14 || sourceCategories.some((category) => !conveyorCategories.has(category))) throw bad('Choose valid filter category tags.');
    const categories = [...new Set(sourceCategories)];
    const sourceRules = Array.isArray(body.rules) ? body.rules : [];
    let rules;
    try {
      const prepared=sourceRules.map(row=>{
        if(row?.categoryId!=null)return row;
        const numeric=row?.itemId==null?null:Number(row.itemId);
        const known=numeric!==null?(itemShort(numeric)||conveyorItemById.get(numeric)?.short):null;
        if(numeric!==null&&(!Number.isInteger(numeric)||!known))throw new Error('Select a known item ID or provide its Rust shortname without an ID.');
        if(known&&row.short&&row.short!==known)throw new Error('Item ID does not match the shortname.');
        const short=known||row?.short;
        const resolved=known?numeric:(conveyorItemByShort.get(short)?.id??[...findItemIds(String(short||''))].find(id=>itemShort(id)===short));
        return {...row,itemId:resolved??null,short};
      });
      rules=normalizeConveyorRules(prepared).map(rule=>({...rule,item:rule.categoryId!==null?rule.item:rule.itemId!==null?(conveyorItemById.get(rule.itemId)?.name||itemName(rule.itemId)):rule.short,
        mode:rule.buffer?'BUFFER':rule.min?'MIN':'MAX',amount:rule.buffer||rule.min||rule.max}));
    } catch(error){throw bad(error.message);}

    for(const rule of rules){const raw=rule.categoryId!==null?rule.item:conveyorItemByShort.get(rule.short)?.category;const tag=({Weapon:'Weapons',Attire:'Clothing',Tool:'Tools',Ammunition:'Ammo',Misc:'Other',Component:'Components'})[raw]||raw;if(conveyorCategories.has(tag)&&!categories.includes(tag))categories.push(tag);}
    return { name, container, containerName: conveyorContainers.get(container)[0], slots, collection, description, categories,
      perfectSmelting: body.perfectSmelting === true, rules, uses: Number.isInteger(previous?.uses) ? previous.uses : 0,
      createdBy: previous?.createdBy || '', createdAt: previous?.createdAt || Date.now(), updatedAt: Date.now() };
  };
  web.get('/api/conveyor-items',need('viewer'),(req,res)=>{res.setHeader('Cache-Control','private, max-age=600');res.json({items:conveyorItems});});
  web.get('/api/conveyor-filters', need('viewer'), (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ filters: [...app.data.conveyorFilters].sort((a, b) => b.updatedAt - a.updatedAt) });
  });
  web.post('/api/conveyor-filters', need('member'), wrap((req) => {
    if (app.data.conveyorFilters.length >= 100) throw bad('The shared library is full (100 configurations).');
    const filter = validateConveyorFilter(req.body);
    filter.id = randomUUID(); filter.createdBy = req.user.username;
    app.data.conveyorFilters.push(filter); app.save(); app.audit?.(req.user.username, `Conveyor filter created: ${filter.name}`);
    return { filter };
  }));
  web.put('/api/conveyor-filters/:id', need('member'), wrap((req) => {
    const index = app.data.conveyorFilters.findIndex((filter) => filter.id === req.params.id);
    if (index < 0) throw bad('Conveyor filter not found.', 404);
    const previous = app.data.conveyorFilters[index];
    if (req.user.role !== 'admin' && previous.createdBy !== req.user.username) throw bad('Only the creator or an admin can edit this filter.', 403);
    const filter = validateConveyorFilter(req.body, previous);
    filter.id = previous.id; filter.createdBy = previous.createdBy; filter.createdAt = previous.createdAt;
    app.data.conveyorFilters[index] = filter; app.save(); app.audit?.(req.user.username, `Conveyor filter updated: ${filter.name}`);
    return { filter };
  }));
  web.post('/api/conveyor-filters/:id/use', need('viewer'), wrap((req) => {
    const filter = app.data.conveyorFilters.find((item) => item.id === req.params.id);
    if (!filter) throw bad('Conveyor filter not found.', 404);
    filter.uses = Math.min(1_000_000_000, (Number.isInteger(filter.uses) ? filter.uses : 0) + 1);
    app.save();
    return { uses: filter.uses };
  }));
  web.delete('/api/conveyor-filters/:id', need('member'), wrap((req) => {
    const filter = app.data.conveyorFilters.find((item) => item.id === req.params.id);
    if (!filter) throw bad('Conveyor filter not found.', 404);
    if (req.user.role !== 'admin' && filter.createdBy !== req.user.username) throw bad('Only the creator or an admin can remove this filter.', 403);
    app.data.conveyorFilters = app.data.conveyorFilters.filter((item) => item.id !== filter.id); app.save();
    app.audit?.(req.user.username, `Conveyor filter removed: ${filter.name}`);
  }));
  web.get('/api/item-icon/:short',need('viewer'),async(req,res)=>{const image=await iconFor(req.params.short);if(!image)return res.status(404).end();res.setHeader('Content-Type','image/png');res.setHeader('Cache-Control','private, max-age=86400');res.end(image);});
  web.get('/api/icon/:id', need('viewer'), async (req, res) => {
    const short = itemShort(Number(req.params.id))||conveyorItemById.get(Number(req.params.id))?.short; const buf = short && await iconFor(short);
    if (!buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'private, max-age=86400'); res.end(buf);
  });
  web.post('/api/items/refresh', need('admin'), wrap(async () => ({ count: await refreshItems() })));

  // ---------- Ressourcen-Heatmaps aus der .map-Datei ----------
  web.get('/api/resources', need('viewer'), (req, res) => {
    const k = resKey(), stored = k && loadResources(k), r = resourcesMatchServer(stored, rust.s.info) ? stored : null;
    const job = mapjob.job;
    res.json(r ? { available: true, res: r.res, size: r.size, meta: r.meta, job, cats: Object.keys(r.cats).map((id) => ({ id, label: CAT_LABELS[id] || id })) } : { available: false, job });
  });
  web.get('/api/resources/:cat', need('viewer'), (req, res) => {
    const k = resKey(), stored = k && loadResources(k), r = resourcesMatchServer(stored, rust.s.info) ? stored : null; const d = r?.cats[req.params.cat];
    if (!d) return res.status(404).json({ error: 'Nicht vorhanden' });
    res.setHeader('Cache-Control', 'no-store'); res.json({ res: r.res, size: r.size, data: d });
  });
  const currentTerrainImage = () => {
    const k = resKey(), resources = k && loadResources(k);
    if (!k || !resourcesMatchServer(resources, rust.s.info)) return null;
    const image = loadMapImage(k, { includeBytes: false });
    if (!image || image.size !== resources.size || String(image.seed) !== String(resources.meta?.boundSeed ?? resources.meta?.seed)) return null;
    return image;
  };
  web.get('/api/map-terrain', need('viewer'), (req, res) => {
    const image = currentTerrainImage();
    if (!image) return res.status(404).json({ error: 'No server-rendered map is available for this Rust server yet.' });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ source: 'map-file', width: image.width, height: image.height, size: image.size, seed: String(image.seed), launchSite: image.launchSite || null, monumentPrefabs: image.monumentPrefabs || [], imageUrl: '/api/map-terrain/image' });
  });
  web.get('/api/monument-callouts', need('viewer'), (req, res) => {
    const scope = calloutScope(rust.s.serverId, rust.s.info);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ scope, positions: scope ? calloutPositions.data.scopes[scope] || [] : [] });
  });
  web.put('/api/monument-callouts', need('admin'), wrap((req) => {
    const scope = calloutScope(rust.s.serverId, rust.s.info);
    if (!scope || req.body.scope !== scope) throw bad('The active map changed. Reload before adjusting callouts.', 409);
    let position;
    try { position = validateCalloutPosition(req.body, rust.s.map?.monuments, Number(rust.s.info.mapSize)); }
    catch (error) { throw bad(error.message); }
    const rows = calloutPositions.data.scopes[scope] ||= [];
    const index = rows.findIndex((p) => p.token === position.token && p.label === position.label && (p.siteKey || null) === (position.siteKey || null));
    if (index < 0 && rows.length >= 500) throw bad('The map already has 500 calibrated callouts.');
    if (index < 0) rows.push(position); else rows[index] = position;
    // Retain a bounded history of wipe-specific corrections.
    const scopes = Object.keys(calloutPositions.data.scopes);
    for (const old of scopes.slice(0, Math.max(0, scopes.length - 30))) if (old !== scope) delete calloutPositions.data.scopes[old];
    calloutPositions.save(true); return position;
  }));
  web.delete('/api/monument-callouts', need('admin'), wrap((req) => {
    const scope = calloutScope(rust.s.serverId, rust.s.info);
    if (!scope || req.body.scope !== scope) throw bad('The active map changed. Reload before resetting callouts.', 409);
    const removed = (calloutPositions.data.scopes[scope] || []).length;
    delete calloutPositions.data.scopes[scope];
    calloutPositions.save(true);
    return { scope, removed };
  }));
  web.get('/api/map-terrain/image', need('viewer'), (req, res) => {
    const image = currentTerrainImage();
    if (!image) return res.status(404).end();
    res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Map-Width', String(image.width)); res.setHeader('X-Map-Height', String(image.height));
    return res.sendFile(image.imagePath);
  });
  const uploadResourceMap = async ({ body, filename, username, expectedServer, allowSeedMismatch = false }) => {
    const k = resKey(); if (!k || !rust.s.info || rust.s.status !== 'connected') throw bad('Connect a Rust server before uploading its map.');
    if (!Buffer.isBuffer(body) || !body.length) throw bad('No map file was received.');
    const info = { ...rust.s.info }, serverId = rust.s.serverId;
    if (expectedServer && (serverId !== expectedServer.serverId || String(info.seed) !== expectedServer.seed || Number(info.mapSize) !== expectedServer.mapSize)) throw bad('The active Rust server changed. Create a new map sync code.');
    let identity; try { identity = validateMapFilename(filename, info, { allowSeedMismatch }); } catch (error) { throw bad(error.message); }
    if (allowSeedMismatch && (!expectedServer || identity.filenameSeedMatches !== false)) throw bad('A seed override is only valid for an explicitly confirmed map upload with a verifiable filename.');
    if (expectedServer && !identity.filenameChecked && expectedServer.requireFilename !== false) throw bad('The map filename does not contain a verifiable server seed. Use the manual upload for custom maps.');
    let processed;
    try { processed = await processMapFile(body, info.mapSize); }
    catch (error) { throw bad(error.message, error.code || 400); }
    const { metadata: w, resources: r, rendered } = processed;
    if (resKey() !== k || rust.s.serverId !== serverId || String(rust.s.info?.seed) !== String(info.seed) || Number(rust.s.info?.mapSize) !== Number(info.mapSize)) throw bad('The active server changed. Upload the map again.');
    saveMapImage(k, rendered, { size: w.size, seed: info.seed, launchSite: w.launchSite, monumentPrefabs: w.monumentPrefabs });
    saveResources(k, r, { uploaded: Date.now(), version: w.version, prefabs: w.prefabs, boundSeed: info.seed, ...identity });
    app.audit(username, identity.filenameSeedMatches === false ? 'Map file uploaded with user-confirmed seed mismatch' : 'Map file uploaded for farming heatmaps');
    broadcast({ t: 'resources' });
    return { categories: Object.keys(r.cats).length };
  };
  web.post('/api/resources/map/check', need('admin'), wrap(req => {
    const { info, serverId, status } = rust.s;
    if (status !== 'connected' || !serverId || !info) throw bad('Connect a Rust server before uploading its map.');
    let identity;
    try { identity = validateMapFilename(req.body?.filename, info, { allowSeedMismatch: true }); }
    catch (error) { throw bad(error.message); }
    return { serverId, seed: String(info.seed), mapSize: Number(info.mapSize), filenameSeed: identity.filenameSeed };
  }));
  web.post('/api/resources/map', need('admin'), express.raw({ type: '*/*', limit: '400mb' }), wrap(async (req) => {
    let filename; try { filename = decodeURIComponent(req.headers['x-map-filename'] || ''); } catch { throw bad('Invalid map filename.'); }
    if (!sameOrigin(req)) throw bad('Invalid request origin.');
    let expectedServer;
    const confirmation = req.headers['x-map-upload-target'];
    if (confirmation) {
      try { expectedServer = JSON.parse(decodeURIComponent(confirmation)); }
      catch { throw bad('Invalid map upload target.'); }
      if (!expectedServer?.serverId) throw bad('Invalid map upload target.');
    }
    const allowSeedMismatch = req.headers['x-map-seed-override'] === 'user-confirmed';
    return uploadResourceMap({ body: req.body, filename, username: req.user.username, expectedServer, allowSeedMismatch });
  }));
  web.post('/api/resources/map-sync-code', need('admin'), wrap(async (req) => {
    if (env.demo) throw bad('Map sync codes require a real paired Rust server.');
    if (typeof rust.refreshServerInfo === 'function') {
      try {
        if (!await rust.refreshServerInfo()) throw new Error('The connected Rust server did not return fresh server info.');
      } catch (error) { throw bad(`Could not refresh the paired Rust server information: ${error.message}`); }
    }
    if (rust.s.status !== 'connected' || !rust.s.serverId || !rust.s.info) throw bad('Connect a Rust server before creating a map sync code.');
    try {
      const ticket = mapSyncCodes.issue(req.user.username, { serverId: rust.s.serverId, mapSize: rust.s.info.mapSize, seed: rust.s.info.seed });
      app.audit(req.user.username, 'One-time local Rust map sync code created');
      return ticket;
    } catch (error) { throw bad(error.message); }
  }));
  web.get('/api/resources/map/sync-info', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const code = /^Bearer ([A-Za-z0-9_-]{40,50})$/.exec(String(req.headers.authorization || ''))?.[1];
    const ticket = code && mapSyncCodes.view(code);
    if (!ticket || !auth.listUsers().some((user) => user.username === ticket.username && user.role === 'admin')) {
      // A one-time capability is valid only while its issuing administrator remains an admin.
      return res.status(401).json({ error: 'Map sync code is invalid, expired, or already used.' });
    }
    const { mapSize, seed, expiresAt } = ticket;
    return res.json({ mapSize, seed, expiresAt });
  });
  web.post('/api/resources/map-sync', (req, res, next) => {
    if (req.headers.origin && !sameOrigin(req)) return res.status(403).json({ error: 'Origin not allowed.' });
    const code = /^Bearer ([A-Za-z0-9_-]{40,50})$/.exec(String(req.headers.authorization || ''))?.[1];
    const ticket = code && mapSyncCodes.reserve(code);
    if (!ticket) return res.status(401).json({ error: 'Map sync code is invalid, expired, or already used.' });
    if (!auth.listUsers().some((user) => user.username === ticket.username && user.role === 'admin')) {
      mapSyncCodes.release(code);
      return res.status(403).json({ error: 'The administrator who created this code no longer has access.' });
    }
    req.mapSyncCode = code; req.mapSyncTicket = ticket; next();
  }, express.raw({ type: '*/*', limit: '400mb' }), async (req, res) => {
    try {
      let filename; try { filename = decodeURIComponent(req.headers['x-map-filename'] || ''); } catch { throw bad('Invalid map filename.'); }
      const allowSeedMismatch = req.headers['x-map-seed-override'] === 'user-confirmed';
      const result = await uploadResourceMap({ body: req.body, filename, username: req.mapSyncTicket.username, expectedServer: req.mapSyncTicket, allowSeedMismatch });
      mapSyncCodes.consume(req.mapSyncCode);
      res.json(result);
    } catch (error) {
      mapSyncCodes.release(req.mapSyncCode);
      res.status(error.code || 400).json(errBody(error));
    }
  }, (error, req, res, next) => {
    if (req.mapSyncCode) mapSyncCodes.release(req.mapSyncCode);
    next(error);
  });
  web.post('/api/resources/auto', need('admin'), wrap((req) => { if (mapjob.running) throw bad('Es läuft bereits ein Abruf'); mapjob.run(true); app.audit(req.user.username, 'RustMaps-Abruf gestartet'); }));
  web.delete('/api/resources', need('admin'), wrap((req) => { const k = resKey(); if (k) { deleteResources(k); deleteMapImage(k); } app.audit(req.user.username, 'Ressourcen-Heatmaps gelöscht'); }));

  // ---------- Kameras ----------
  web.post('/api/cameras', need('member'), wrap((req) => {
    const sv = rust.server; if (!sv) throw bad('Kein Server aktiv');
    const id = String(req.body.id || '').trim().toUpperCase().slice(0, 40); if (!/^[A-Z0-9_ .-]{1,40}$/.test(id)) throw bad('Ungültige Kamera-ID');
    sv.cameras ||= []; if (sv.cameras.some((c) => c.id === id)) throw bad('Kamera existiert schon');
    sv.cameras.push({ id, name: String(req.body.name || id).slice(0, 40) }); app.save(); broadcast({ t: 'cameras', cameras: sv.cameras });
  }));
  web.delete('/api/cameras/:id', need('member'), wrap((req) => {
    const sv = rust.server; if (!sv) return; sv.cameras = (sv.cameras || []).filter((c) => c.id !== req.params.id); app.save(); broadcast({ t: 'cameras', cameras: sv.cameras });
  }));
  web.post('/api/devices/:id/check', need('member'), wrap(async (req) => { const d = await rust.refreshDevice(dev(req)); return { ok: d.online, error: d.error || null }; }));

  // ---------- Chat & Notizen ----------
  web.post('/api/chat', need('member'), wrap(async (req) => {
    const t = String(req.body.text || '').trim().slice(0, 200); if (!t) throw bad('Leer');
    if (!rust.connected) throw bad('Nicht mit dem Rust-Server verbunden');
    const teamName = rust.s.team.members.find(m => String(m.steamId) === String(req.user.steamId))?.name;
    const name = String(teamName || await steamNickname(req.user.steamId) || req.user.discordName || (/^7656119\d{10}$/.test(req.user.username) ? 'Web player' : req.user.username)).replace(/[\r\n\[\]]/g, '').slice(0, 64);
    rust.sendChat(`[Web ${name}] ${t}`);
  }));
  web.post('/api/notes', need('member'), wrap((req) => {
    const { x, y } = req.body; if (![x, y].every(Number.isFinite)) throw bad('Ungültige Position');
    const n = { id: Date.now(), x, y, text: String(req.body.text || '').slice(0, 80), color: /^#[0-9a-f]{6}$/i.test(req.body.color) ? req.body.color : '#ffcc00', by: req.user.username };
    app.data.notes.push(n); app.save(); broadcast({ t: 'notes', notes: app.data.notes });
  }));
  web.delete('/api/notes/:id', need('member'), wrap((req) => {
    app.data.notes = app.data.notes.filter((n) => n.id !== Number(req.params.id)); app.save(); broadcast({ t: 'notes', notes: app.data.notes });
  }));

  // ---------- Shared map bases and reference screenshots ----------
  const findBase = (id) => activeBases().find((b) => b.id === id);
  const publishBases = () => broadcast({ t: 'bases', bases: activeBases() });
  web.get('/api/bases', need('viewer'), (req, res) => res.json(activeBases()));
  web.post('/api/bases', need('member'), wrap((req) => {
    const sv = rust.server, info = rust.s.info;
    if (!sv || !info) throw bad('Connect to the Rust server before adding a base.');
    const existing = activeBases();
    if (existing.length >= BASE_LIMITS.perServer) throw bad(`A server can have at most ${BASE_LIMITS.perServer} shared bases.`);
    const fields = validateBaseInput(req.body, info.mapSize);
    if (existing.some((b) => b.name.toLowerCase() === fields.name.toLowerCase())) throw bad('A base with that name already exists on this server.');
    const base = { id: randomUUID(), serverId: sv.id, serverName: info.name, mapSize: info.mapSize, seed: info.seed, wipeTime: info.wipeTime, mapName: info.map, ...fields, screenshots: [], plan: emptyBasePlan(), builderEditors: [req.user.username], createdAt: Date.now(), updatedAt: Date.now(), createdBy: req.user.username };
    app.data.bases.push(base); app.save(); publishBases(); return { base };
  }));
  web.patch('/api/bases/:id', need('member'), wrap((req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    if (req.body?.rebindCurrentMap === true && (!Number.isFinite(rust.s.info?.mapSize) || rust.s.info.mapSize <= 0 || !Number.isFinite(req.body.x) || !Number.isFinite(req.body.y))) throw new Error('Choose a position on the current server map before reusing this base.');
    if (baseMapMismatch(base, rust.s.info) && (req.body?.x !== undefined || req.body?.y !== undefined) && req.body?.rebindCurrentMap !== true) throw new Error('This base belongs to a different map. Use Move on map to place it on the current map.');
    const fields = validateBaseInput({ name: req.body?.name ?? base.name, description: req.body?.description ?? base.description, x: req.body?.x ?? base.x, y: req.body?.y ?? base.y, mapHeading: req.body?.mapHeading === undefined ? (base.mapHeading ?? 0) : req.body.mapHeading }, rust.s.info?.mapSize || base.mapSize);
    if (activeBases().some((b) => b.id !== base.id && b.name.toLowerCase() === fields.name.toLowerCase())) throw bad('A base with that name already exists on this server.');
    if (req.body?.rebindCurrentMap === true) {
      const info = rust.s.info;
      Object.assign(base, { seed: info.seed, mapSize: info.mapSize, wipeTime: info.wipeTime, mapName: info.map });
    }
    Object.assign(base, fields, { updatedAt: Date.now() }); app.save(); publishBases(); return { base };
  }));
  web.get('/api/bases/:id/plan', need('viewer'), (req, res) => {
    const base = findBase(req.params.id); if (!base) return res.status(404).json({ error: 'Base not found.' });
    base.plan ||= emptyBasePlan(); base.builderEditors ||= [base.createdBy];
    res.json({ base: { id: base.id, name: base.name, x: base.x, y: base.y, mapSize: base.mapSize, mapHeading: base.mapHeading ?? 0, createdBy: base.createdBy }, plan: base.plan,
      editors: base.builderEditors, canEdit: mayEditBase(base, req.user), canManageEditors: req.user.role === 'admin' || base.createdBy === req.user.username });
  });
  web.post('/api/bases/:id/plan/actions', need('member'), wrap((req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    if (!mayEditBase(base, req.user)) throw bad('You do not have building rights for this base.', 403);
    checkPlanRevision(base.plan, req.body?.expectedRevision);
    const result = applyBasePlanOperation(base.plan, { ...req.body, by: req.user.username });
    base.plan = result.plan; base.updatedAt = Date.now(); app.save();
    broadcast({ t: 'basePlan', baseId: base.id, plan: base.plan, editor: req.user.username });
    return result;
  }));
  web.put('/api/bases/:id/plan', need('member'), wrap((req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    if (!mayEditBase(base, req.user)) throw bad('You do not have building rights for this base.', 403);
    checkPlanRevision(base.plan, req.body?.expectedRevision);
    let plan; try { plan = validateBasePlan(req.body?.plan); } catch (e) { throw bad(e.message); }
    base.plan = { ...plan, revision: (base.plan?.revision || 0) + 1 };
    base.updatedAt = Date.now(); app.save();
    broadcast({ t: 'basePlan', baseId: base.id, plan: base.plan, editor: req.user.username });
    return { plan: base.plan };
  }));
  web.put('/api/bases/:id/editors', need('member'), wrap((req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    if (req.user.role !== 'admin' && base.createdBy !== req.user.username) throw bad('Only the base owner can manage building rights.', 403);
    const username = String(req.body?.username || '').trim();
    if (!auth.listUsers().some((u) => u.username === username)) throw bad('Choose an existing OpenRustPlus user.');
    base.builderEditors ||= [base.createdBy];
    const allow = req.body?.allow === true;
    if (allow && !base.builderEditors.includes(username)) base.builderEditors.push(username);
    if (!allow && username !== base.createdBy) base.builderEditors = base.builderEditors.filter((name) => name !== username);
    if (!allow) cancelBuilderInvitesForUser(app.data, 'base', base.id, auth.listUsers().find((user) => user.username === username));
    app.save();
    broadcast({ t: 'baseEditors', baseId: base.id, editors: base.builderEditors });
    return { editors: base.builderEditors };
  }));
  web.delete('/api/bases/:id', need('member'), wrap(async (req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    app.data.bases = app.data.bases.filter((b) => b.id !== base.id); app.save();
    await fs.rm(path.join(baseFiles, base.id), { recursive: true, force: true }); publishBases();
  }));
  web.get('/api/bases/:id/screenshots/:imageId', need('viewer'), async (req, res) => {
    const base = findBase(req.params.id), shot = base?.screenshots?.find((s) => s.id === req.params.imageId);
    if (!shot) return res.status(404).json({ error: 'Screenshot not found.' });
    try {
      const file = await fs.readFile(path.join(baseFiles, base.id, `${shot.id}.${shot.ext}`));
      res.setHeader('Content-Type', shot.type); res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Cache-Control', 'private, max-age=300'); res.end(file);
    } catch { res.status(404).json({ error: 'Screenshot not found.' }); }
  });
  web.post('/api/bases/:id/screenshots', need('member'), express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: `${BASE_LIMITS.screenshotBytes}` }), wrap(async (req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    base.screenshots ||= [];
    if (base.screenshots.length >= BASE_LIMITS.screenshotsPerBase) throw bad(`A base can have at most ${BASE_LIMITS.screenshotsPerBase} screenshots.`);
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    let ext; try { ext = imageExtension(type, req.body); } catch (e) { throw bad(e.message); }
    const id = randomUUID(), dir = path.join(baseFiles, base.id);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    await fs.writeFile(path.join(dir, `${id}.${ext}`), req.body, { flag: 'wx', mode: 0o600 });
    base.screenshots.push({ id, ext, type, size: req.body.length, uploadedAt: Date.now(), uploadedBy: req.user.username });
    base.updatedAt = Date.now(); app.save(); publishBases(); return { screenshot: base.screenshots.at(-1) };
  }));
  web.delete('/api/bases/:id/screenshots/:imageId', need('member'), wrap(async (req) => {
    const base = findBase(req.params.id); if (!base) throw bad('Base not found.', 404);
    const shot = base.screenshots?.find((s) => s.id === req.params.imageId); if (!shot) throw bad('Screenshot not found.', 404);
    base.screenshots = base.screenshots.filter((s) => s.id !== shot.id); base.updatedAt = Date.now(); app.save();
    await fs.rm(path.join(baseFiles, base.id, `${shot.id}.${shot.ext}`), { force: true }); publishBases();
  }));

  // ---------- Collaborative ship builder and simulator ----------
  const publishShips = () => broadcast({ t: 'ships', ships: activeShips() });
  web.get('/api/ships', need('viewer'), (req, res) => res.json(activeShips()));
  web.post('/api/ships', need('member'), wrap((req) => {
    const server = rust.server; if (!server || !rust.s.info) throw bad('Connect to a Rust server before creating a ship.');
    const plotName = String(req.body?.plotName || '').trim();
    if (!plotName || plotName.length > 60) throw bad('Shipyard name must be 1–60 characters.');
    const existingPlot = activeShips().find((s) => s.plotName?.toLowerCase() === plotName.toLowerCase());
    const plotId = existingPlot?.plotId || randomUUID();
    if (activeShips().filter((s) => s.plotId === plotId).length >= SHIP_LIMITS.perPlot) throw bad(`A boat building station can have at most ${SHIP_LIMITS.perPlot} ships.`);
    const name = String(req.body?.name || '').trim();
    if (!name || name.length > 50) throw bad('Ship name must be 1–50 characters.');
    if (activeShips().some((s) => s.name.toLowerCase() === name.toLowerCase())) throw bad('A ship with that name already exists in this shipyard.');
    const ship = { id: randomUUID(), plotId, plotName, serverId: server.id, serverName: rust.s.info.name, name, plan: emptyShipPlan(), builderEditors: [req.user.username], createdBy: req.user.username, createdAt: Date.now(), updatedAt: Date.now() };
    app.data.ships.push(ship); app.save(); publishShips(); return { ship };
  }));
  web.get('/api/ships/:id/plan', need('viewer'), (req, res) => {
    const ship = findShip(req.params.id); if (!ship) return res.status(404).json({ error: 'Ship not found.' });
    ship.plan ||= emptyShipPlan(); ship.builderEditors ||= [ship.createdBy];
    res.json({ ship: { id: ship.id, name: ship.name, plotName: ship.plotName, serverId: ship.serverId, createdBy: ship.createdBy }, plan: ship.plan,
      editors: ship.builderEditors, canEdit: mayEditShip(ship, req.user), canManageEditors: req.user.role === 'admin' || ship.createdBy === req.user.username,
      lockedBy: shipDrivers.get(ship.id)?.user?.username || null, simulation: simulateShip(ship.plan) });
  });
  web.post('/api/ships/:id/plan/actions', need('member'), wrap((req) => {
    const ship = findShip(req.params.id); if (!ship) throw bad('Ship not found.', 404);
    if (!mayEditShip(ship, req.user)) throw bad('You do not have building rights for this ship.', 403);
    if (shipDrivers.has(ship.id)) throw bad(`This ship is being driven by ${shipDrivers.get(ship.id).user.username}.`, 423);
    checkPlanRevision(ship.plan, req.body?.expectedRevision);
    const result = applyShipPlanOperation(ship.plan, req.body, req.user.username);
    ship.plan = result.plan; ship.updatedAt = Date.now(); app.save();
    broadcast({ t: 'shipPlan', shipId: ship.id, plan: ship.plan, editor: req.user.username });
    publishShips();
    return { ...result, simulation: simulateShip(ship.plan) };
  }));
  web.put('/api/ships/:id/plan', need('member'), wrap((req) => {
    const ship = findShip(req.params.id); if (!ship) throw bad('Ship not found.', 404);
    if (!mayEditShip(ship, req.user)) throw bad('You do not have building rights for this ship.', 403);
    const lock = shipDrivers.get(ship.id); if (lock) throw bad('Release the steering wheel before replacing this ship plan.', 409);
    checkPlanRevision(ship.plan, req.body?.expectedRevision);
    let plan; try { plan = validateShipPlan(req.body?.plan); } catch (e) { throw bad(e.message); }
    ship.plan = { ...plan, revision: (ship.plan?.revision || 0) + 1 }; ship.updatedAt = Date.now();
    app.save(); publishShips(); broadcast({ t: 'shipPlan', shipId: ship.id, plan: ship.plan, editor: req.user.username });
    return { plan: ship.plan, simulation: simulateShip(ship.plan) };
  }));
  web.put('/api/ships/:id/editors', need('member'), wrap((req) => {
    const ship = findShip(req.params.id); if (!ship) throw bad('Ship not found.', 404);
    if (req.user.role !== 'admin' && ship.createdBy !== req.user.username) throw bad('Only the ship owner can manage building rights.', 403);
    const username = String(req.body?.username || '').trim();
    if (!auth.listUsers().some((u) => u.username === username)) throw bad('Choose an existing OpenRustPlus user.');
    ship.builderEditors ||= [ship.createdBy];
    if (req.body?.allow === true && !ship.builderEditors.includes(username)) ship.builderEditors.push(username);
    if (req.body?.allow !== true && username !== ship.createdBy) {
      ship.builderEditors = ship.builderEditors.filter((name) => name !== username);
      cancelBuilderInvitesForUser(app.data, 'ship', ship.id, auth.listUsers().find((user) => user.username === username));
      const driver = shipDrivers.get(ship.id);
      if (driver?.user?.username === username) { shipDrivers.delete(ship.id); driver.shipControls = null; publishShipDrive(ship.id); }
    }
    app.save(); broadcast({ t: 'shipEditors', shipId: ship.id, editors: ship.builderEditors });
    return { editors: ship.builderEditors };
  }));
  web.delete('/api/ships/:id', need('member'), wrap((req) => {
    const ship = findShip(req.params.id); if (!ship) throw bad('Ship not found.', 404);
    if (req.user.role !== 'admin' && ship.createdBy !== req.user.username) throw bad('Only the ship owner can remove it.', 403);
    if (shipDrivers.has(ship.id)) throw bad('Stop driving before removing this ship.', 423);
    app.data.ships = app.data.ships.filter((s) => s.id !== ship.id); app.save(); publishShips();
  }));
  web.get('/api/ships/:id/simulation', need('viewer'), (req, res) => {
    const ship = findShip(req.params.id); if (!ship) return res.status(404).json({ error: 'Ship not found.' });
    const setting = { windDirection: Number(req.query.windDirection) || 0, windStrength: Number(req.query.windStrength ?? 0.65), shallowWater: req.query.shallowWater === '1', anchorDropped: req.query.anchorDropped === '1', sailsDeployed: req.query.sailsDeployed !== '0', enginesRunning: req.query.enginesRunning !== '0', throttle: Number(req.query.throttle ?? 1), steering: Number(req.query.steering) || 0 };
    res.json(simulateShip(ship.plan, setting));
  });

  // ---------- Umfragen ----------
  web.post('/api/polls', need('member'), wrap((req) => {
    const b = req.body || {};
    const r = polls.start({ question: b.question, options: Array.isArray(b.options) ? b.options.slice(0, 20) : [], seconds: b.seconds, by: req.user.username });
    app.audit(req.user.username, `Umfrage gestartet: ${r.poll.question}`);
  }));
  web.post('/api/polls/vote', need('member'), wrap((req) => {
    polls.vote(`web:${req.user.username}`, req.user.username, Number(req.body?.option));
  }));
  web.delete('/api/polls/active', need('member'), wrap((req) => { polls.end(`beendet von ${req.user.username}`); }));

  // ---------- Clan ----------
  const clanLast = new Map();
  web.post('/api/clan/chat', need('member'), wrap(async (req) => {
    if (Date.now() - (clanLast.get(req.user.username) || 0) < 2000) throw bad('Bitte kurz warten', 429);
    clanLast.set(req.user.username, Date.now());
    const t = String(req.body?.text || '').trim().slice(0, 100); if (!t) throw bad('Leer');
    if (!rust.connected) throw bad('Nicht mit dem Rust-Server verbunden');
    await rust.sendClanChat(`[Web ${req.user.username}] ${t}`);
  }));

  // ---------- Admin ----------
  web.get('/api/settings', need('admin'), (req, res) => res.json({ ...publicSettings(settings.data), rustmapsKeySet: !!rustmapsKey(), rustmapsKeyFromEnvironment: !!env.rustmapsApiKey, steamWebApiKeySet: !!steamKey(), steamWebApiKeyFromEnvironment: !!env.steamWebApiKey, discordStatus: getDiscordStatus(), discordGatewayStatus: getDiscordGatewayStatus(), chatMasterStatus: getChatMasterStatus() }));
  web.put('/api/settings/steam', need('admin'), wrap((req) => {
    if (env.steamWebApiKey) throw bad('The Steam Web API key is configured in the server environment.');
    const apiKey = String(req.body?.apiKey || '').trim();
    if (!/^[a-f0-9]{32}$/i.test(apiKey)) throw bad('Steam Web API keys must contain 32 hexadecimal characters.');
    settings.data.steamWebApiKey = apiKey; settings.save(); steamFriends.clear();
    app.audit(req.user.username, 'Steam Web API key configured');
  }));
  web.delete('/api/settings/steam', need('admin'), wrap((req) => {
    if (env.steamWebApiKey) throw bad('The Steam Web API key is configured in the server environment.');
    settings.data.steamWebApiKey = ''; settings.save(); steamFriends.clear();
    app.audit(req.user.username, 'Steam Web API key removed');
  }));
  web.put('/api/settings', need('admin'), wrap((req) => {
    const b = req.body, s = settings.data;
    if ('prefix' in b) { if (!validatePrefix(b.prefix)) throw bad('Prefix: 1–3 Zeichen, keine Leerzeichen, darf nicht mit / beginnen'); s.prefix = b.prefix; }
    if (typeof b.botTag === 'string') s.botTag = b.botTag.slice(0, 20);
    if (typeof b.rustmapsApiKey === 'string' && b.rustmapsApiKey.trim()) { if (!/^[\w-]{8,100}$/.test(b.rustmapsApiKey.trim())) throw bad('API-Key hat ein ungültiges Format'); s.rustmapsApiKey = b.rustmapsApiKey.trim(); }
    if (b.clearRustmapsKey === true) s.rustmapsApiKey = '';
    for (const k of ['commandsEnabled', 'switchCommandsLeaderOnly', 'heatmapRecording', 'autoSwitchOnPair', 'rustmapsAuto']) if (typeof b[k] === 'boolean') s[k] = b[k];
    if (Array.isArray(b.disabledCommands)) s.disabledCommands = b.disabledCommands.filter((n) => commands.list().some((c) => c.name === n));
    if (Number.isFinite(b.pollIntervalMs)) s.pollIntervalMs = Math.min(15000, Math.max(2000, b.pollIntervalMs));
    if (Number.isFinite(b.afkMinutes)) s.afkMinutes = Math.min(120, Math.max(1, b.afkMinutes));
    if (Number.isFinite(b.heatmapSampleSeconds)) s.heatmapSampleSeconds = Math.min(60, Math.max(2, b.heatmapSampleSeconds));
    if (typeof b.discordWebhook === 'string' && b.discordWebhook.trim()) { if (!discordOk(b.discordWebhook.trim())) throw bad('Nur gültige Discord-Webhook-URLs über HTTPS erlaubt'); s.discordWebhook = b.discordWebhook.trim(); }
    if (b.announce) for (const k of Object.keys(DEFAULT_SETTINGS.announce)) if (b.announce[k]) s.announce[k] = { chat: !!b.announce[k].chat, discord: !!b.announce[k].discord };
    settings.save(); app.audit(req.user.username, 'Einstellungen geändert');
    broadcast({ t: 'settings', settings: { prefix: s.prefix, botTag: s.botTag, afkMinutes: s.afkMinutes } });
  }));
  let discordTestLast = 0;
  web.post('/api/settings/discord/test', need('admin'), wrap(async (req) => {
    if (!settings.data.discordWebhook) throw bad('Kein Discord-Webhook eingerichtet');
    const now = Date.now();
    if (now - discordTestLast < 10_000) throw bad('Bitte vor dem nächsten Test kurz warten', 429);
    discordTestLast = now;
    const ok = await sendDiscord('OpenRustPlus: Webhook-Test erfolgreich.');
    if (!ok) throw bad('Discord-Test fehlgeschlagen. Prüfe Webhook und Discord-Status.');
    return { ok: true };
  }));
  web.delete('/api/settings/discord', need('admin'), wrap(() => { settings.data.discordWebhook = ''; settings.save(); }));
  web.put('/api/settings/discord-bot', need('admin'), wrap((req) => {
    const b = req.body || {}, s = settings.data;
    const fields = [['applicationId', 'discordApplicationId'], ['publicKey', 'discordPublicKey'], ['guildId', 'discordGuildId'], ['alertChannelId', 'discordAlertChannelId']];
    for (const [input, key] of fields) if (typeof b[input] === 'string') {
      const value = b[input].trim();
      if (value && !/^\d{5,24}$/.test(value) && input !== 'publicKey') throw bad(`${input} must be a numeric Discord ID`);
      if (input === 'publicKey' && value && !/^[a-f\d]{64}$/i.test(value)) throw bad('Public key must be 64 hexadecimal characters');
      s[key] = value;
    }
    if (typeof b.botToken === 'string' && b.botToken.trim()) {
      const token = b.botToken.trim(); if (token.length > 256 || /\s/.test(token)) throw bad('Bot token has an invalid format'); s.discordBotToken = token;
    }
    if (b.clearBotToken === true) s.discordBotToken = '';
    if (b.commandRoles) { try { s.discordCommandRoles = normalizeDiscordRoles(b.commandRoles); } catch (e) { throw bad(e.message); } }
    settings.save(); app.audit(req.user.username, 'Discord bot settings changed'); discordGateway?.reconcile();
  }));
  web.post('/api/settings/discord-bot/register', need('admin'), wrap(async () => {
    if (!discordBot) throw bad('Discord bot interactions are unavailable');
    try { const commands = await discordBot.registerCommands(); return { ok: true, count: commands.length }; } catch (e) { throw bad(e.message); }
  }));
  web.delete('/api/settings/discord-bot', need('admin'), wrap(() => {
    for (const key of ['discordBotToken', 'discordApplicationId', 'discordPublicKey', 'discordGuildId', 'discordAlertChannelId']) settings.data[key] = '';
    settings.data.discordCommandRoles = { rust_status: [], rust_events: [], rust_devices: [], rust_chat: [], rust_switch: [] };
    settings.save(); discordGateway?.reconcile();
  }));
  web.get('/api/users', need('admin'), wrap(async () => adminUserView(auth.listUsers(), steamNickname)));
  web.post('/api/users', need('admin'), wrap((req) => { auth.addUser(req.body.username, req.body.password, req.body.role); app.audit(req.user.username, `Benutzer ${req.body.username} angelegt`); }));
  web.patch('/api/users/:name', need('admin'), wrap((req) => {
    if (req.body.role) auth.setRole(req.params.name, req.body.role);
    if (req.body.password) auth.setPassword(req.params.name, req.body.password);
    app.audit(req.user.username, `Benutzer ${req.params.name} geändert`);
  }));
  web.delete('/api/users/:name', need('admin'), wrap((req) => {
    if (req.params.name === req.user.username) throw bad('Du kannst dich nicht selbst löschen');
    auth.deleteUser(req.params.name); delete preferences.data.users[req.params.name]; preferences.save(true); app.audit(req.user.username, `Benutzer ${req.params.name} gelöscht`);
  }));
  web.get('/api/audit', need('admin'), (req, res) => res.json(app.data.audit.slice(0, 100)));

  web.get('/api/accounts', need('admin'), (req, res) => res.json(pairing.status()));
  web.post('/api/accounts/import-code', need('admin'), wrap((req) => { const ticket = importCodes.issue(req.user.username); app.audit(req.user.username, 'Rust+-Direktimport-Code erstellt'); return ticket; }));
  web.get('/api/accounts/import-code/:id/status', need('admin'), wrap((req,res) => {
    res.setHeader('Cache-Control','private, no-store');
    const status=importCodes.status(req.params.id,req.user.username);
    if(!status) throw Object.assign(new Error('Import status not found.'),{code:404});
    return status;
  }));
  web.post('/api/accounts/import-code/revoke', need('admin'), wrap((req) => {
    const revoked = importCodes.revoke(req.body?.code, req.user.username);
    if (revoked) app.audit(req.user.username, 'Rust+ direct import code revoked');
    return { revoked };
  }));
  web.post('/api/accounts/import', wrap((req) => {
    const ip = req.ip, now = Date.now(), hit = importAttempts.get(ip) || { count: 0, resetAt: now + 60_000 };
    if (!importAttempts.has(ip) && importAttempts.size >= 500) {
      for (const [key, value] of importAttempts) if (value.resetAt <= now) importAttempts.delete(key);
      if (importAttempts.size >= 500) throw bad('Zu viele Importversuche. Bitte später erneut versuchen.', 429);
    }
    if (hit.resetAt <= now) { hit.count = 0; hit.resetAt = now + 60_000; }
    if (++hit.count > 12) { importAttempts.set(ip, hit); throw bad('Zu viele Importversuche. Bitte eine Minute warten.', 429); }
    importAttempts.set(ip, hit);
    if (req.headers.origin && !sameOrigin(req)) throw bad('Origin nicht erlaubt', 403);
    const host = String(req.hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
    const loopback = host === 'localhost' || host === '::1' || host === '127.0.0.1';
    if (!req.secure && !loopback) throw bad('Der direkte Import benötigt HTTPS.', 400);
    const bearer = /^Bearer ([A-Za-z0-9_-]{40,50})$/.exec(String(req.headers.authorization || ''))?.[1];
    const config = req.body?.config, label = String(req.body?.label || '').trim();
    if (!validImportedConfig(config) || Buffer.byteLength(JSON.stringify(config)) > 256 * 1024) throw bad('Ungültige oder zu große Rust+-Konfiguration');
    if (label.length > 30 || /[\u0000-\u001f\u007f]/.test(label)) throw bad('Die Kontobezeichnung darf höchstens 30 Zeichen haben.');
    const ticket = importCodes.consume(bearer);
    if (!ticket) throw bad('Import-Code ungültig, abgelaufen oder bereits verwendet.', 401);
    if (!auth.listUsers().some((u) => u.username === ticket.username && u.role === 'admin')) { importCodes.finish(ticket.id,false); throw bad('The administrator who created this import code no longer has access.', 403); }
    let id;
    try { id = pairing.add(label || undefined, config); importCodes.finish(ticket.id,true); }
    catch(error) { importCodes.finish(ticket.id,false); throw error; }
    app.audit(ticket.username, `Rust+-Konto „${label || 'Konto'}“ per Konfigurationsprogramm hinzugefügt`);
    return { id };
  }));
  web.post('/api/accounts', need('admin'), wrap((req) => { const id = pairing.add(req.body.label, req.body.config); app.audit(req.user.username, `Rust+-Konto „${req.body.label}“ hinzugefügt`); return { id }; }));
  web.delete('/api/accounts/:id', need('admin'), wrap((req) => { pairing.remove(req.params.id); app.audit(req.user.username, 'Rust+-Konto entfernt'); }));
  web.post('/api/servers', need('admin'), wrap((req) => {
    const b = req.body; if (!b.ip || !b.port || !b.playerId || !b.playerToken) throw bad('ip, port, playerId, playerToken nötig');
    rust.upsertServer(b); rust.emit('status');
  }));
  web.post('/api/servers/:id/connect', need('admin'), wrap(async (req) => { await rust.connect(req.params.id); }));
  web.post('/api/disconnect', need('admin'), wrap(() => rust.disconnect()));
  web.delete('/api/servers/:id', need('admin'), wrap((req) => { rust.removeServer(req.params.id); rust.emit('status'); }));
  if (env.demo) web.post('/api/demo/say', need('admin'), wrap((req) => rust.client?.say?.(req.body.name || 'Anna', req.body.text)));

  web.use(express.static(PUB, { setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') })); // ETag-Prüfung: Updates greifen sofort

  // ---------- WebSocket ----------
  const server = http.createServer(web);
  server.on('close',()=>roster.stop?.());
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false });
  const refreshSocketUser = (ws) => {
    const current = auth.readToken(ws.sessionToken);
    if (!current) { ws.close(1008, 'Session expired or account removed'); return false; }
    ws.user = current;
    const ship = ws.shipId && findShip(ws.shipId);
    if (shipDrivers.get(ws.shipId) === ws && (!ship || !auth.roleAtLeast(current, 'member') || !mayEditShip(ship, current))) {
      const id = ws.shipId; shipDrivers.delete(id); ws.shipControls = null; publishShipDrive(id);
    }
    return true;
  };
  server.on('upgrade', (req, socket, head) => {
    const u = req.url === '/ws' && sameOrigin(req) ? user(req) : null;
    if (!u) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
    wss.handleUpgrade(req, socket, head, (ws) => {
      // Protocol errors (including oversized frames) close this client, not Node.
      ws.on('error', () => {});
      ws.user = u; ws.sessionToken = auth.cookieFrom(req.headers.cookie); ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); ws.send(JSON.stringify(snapshot(u)));
      steamNickname(u.steamId).then((name) => {
        if (ws.readyState !== 1 || !name) return;
        ws.displayName = name;
        if (ws.baseId) publishBasePresence(ws.baseId);
        if (ws.shipId) publishShipPresence(ws.shipId);
      }).catch(() => {});
      const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
      const leave = () => {
        if (ws.baseId) { const id = ws.baseId; ws.baseId = null; ws.baseCursor = null; ws.baseAvatar = null; publishBasePresence(id); }
        if (ws.shipId) { const id = ws.shipId; ws.shipId = null; ws.shipPosition = null; if (shipDrivers.get(id) === ws) shipDrivers.delete(id); publishShipPresence(id); publishShipDrive(id); }
        if (ws.cam) { rust.releaseCamera(ws); ws.cam = null; }
      };
      ws.on('close', leave);
      ws.on('message', async (raw) => {
        if (!refreshSocketUser(ws)) return;
        let m; try { m = JSON.parse(raw); } catch { return; }
        if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string' || m.t.length > 40) return;
        if (m.t === 'baseJoin') {
          const base = findBase(String(m.baseId || ''));
          if (!base) return send({ t: 'basePresence', baseId: m.baseId, participants: [], error: 'Base not found.' });
          if (ws.baseId && ws.baseId !== base.id) leave();
          ws.baseId = base.id; ws.baseCursor = null; ws.baseAvatar = null; publishBasePresence(base.id); return;
        }
        if (m.t === 'baseLeave') { if (ws.baseId) leave(); return; }
        if (m.t === 'baseCursor') {
          if (ws.baseId !== m.baseId || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
          ws.baseCursor = { x: Math.max(-24, Math.min(24, m.x)), y: Math.max(-24, Math.min(24, m.y)) };
          publishBasePresence(ws.baseId); return;
        }
        if (m.t === 'baseWalk') {
          if (ws.baseId !== m.baseId) return;
          const avatar = normalizeBaseAvatar(m);
          if (!avatar) return;
          ws.baseAvatar = avatar;
          publishBasePresence(ws.baseId); return;
        }
        if (m.t === 'shipJoin') {
          const ship = findShip(String(m.shipId || ''));
          if (!ship) return send({ t: 'shipPresence', shipId: m.shipId, participants: [], error: 'Ship not found.' });
          if (ws.shipId && ws.shipId !== ship.id) leave();
          ws.shipId = ship.id; ws.shipPosition = null; publishShipPresence(ship.id); publishShipDrive(ship.id); return;
        }
        if (m.t === 'shipLeave') { if (ws.shipId) leave(); return; }
        if (m.t === 'shipCursor') {
          if (ws.shipId !== m.shipId || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
          ws.shipPosition = { x: Math.max(-SHIP_LIMITS.coordinate, Math.min(SHIP_LIMITS.coordinate, m.x)), y: Math.max(-SHIP_LIMITS.coordinate, Math.min(SHIP_LIMITS.coordinate, m.y)) };
          publishShipPresence(ws.shipId); return;
        }
        if (m.t === 'shipDriveStart') {
          const ship = findShip(String(m.shipId || ''));
          if (!ship || ws.shipId !== ship.id) return send({ t: 'shipDrive', shipId: m.shipId, error: 'Join the ship session before taking the wheel.' });
          const currentUser = auth.readToken(auth.cookieFrom(req.headers.cookie));
          if (!auth.roleAtLeast(currentUser, 'member') || !mayEditShip(ship, currentUser)) return send({ t: 'shipDrive', shipId: ship.id, error: 'You need build rights to take the wheel.' });
          if (!(ship.plan?.pieces || []).some((piece) => piece.type === 'wheel')) return send({ t: 'shipDrive', shipId: ship.id, error: 'Add a steering wheel before taking the wheel.' });
          const active = shipDrivers.get(ship.id);
          if (active && active !== ws) return send({ t: 'shipDrive', shipId: ship.id, error: `${active.user.username} is already driving.` });
          shipDrivers.set(ship.id, ws); ws.shipControls = { throttle: 0, steering: 0 }; publishShipDrive(ship.id); return;
        }
        if (m.t === 'shipDriveStop') {
          if (ws.shipId && shipDrivers.get(ws.shipId) === ws) { const id = ws.shipId; shipDrivers.delete(id); ws.shipControls = null; publishShipDrive(id); }
          return;
        }
        if (m.t === 'shipDriveInput') {
          const id = String(m.shipId || ''), ship = findShip(id);
          if (!ship || shipDrivers.get(id) !== ws) return;
          const currentUser = auth.readToken(auth.cookieFrom(req.headers.cookie));
          if (!auth.roleAtLeast(currentUser, 'member') || !mayEditShip(ship, currentUser)) {
            shipDrivers.delete(id); ws.shipControls = null; publishShipDrive(id); return;
          }
          ws.shipControls = { throttle: Math.max(-1, Math.min(1, Number(m.throttle) || 0)), steering: Math.max(-1, Math.min(1, Number(m.steering) || 0)) };
          broadcast({ t: 'shipDriveInput', shipId: id, username: ws.user.username, ...ws.shipControls }); return;
        }
        if (!m.t?.startsWith('cam')) return;
        if (!auth.roleAtLeast(auth.readToken(auth.cookieFrom(req.headers.cookie)), 'member')) return send({ t: 'camError', error: 'Keine Berechtigung (mindestens member)' });
        try {
          if (m.t === 'camOpen') {
            if (!(rust.server?.cameras || []).some((c) => c.id === m.id)) throw new Error('Kamera unbekannt');
            leave(); const info = await rust.openCamera(m.id, ws); ws.cam = m.id; send({ t: 'camInfo', id: m.id, info });
          } else if (m.t === 'camClose') leave();
          else if (m.t === 'camInput') await rust.cameraInput(m.buttons, Math.max(-1, Math.min(1, m.x)), Math.max(-1, Math.min(1, m.y)));
          else if (m.t === 'camAction') await rust.cameraAction(m.kind);
        } catch (e) { send({ t: 'camError', ...errBody(e) }); }
      });
    });
  });
  const heartbeat = setInterval(() => wss.clients.forEach((ws) => { if (!refreshSocketUser(ws)) return; if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }), 30000);
  server.on('close', () => { clearInterval(heartbeat); for (const ws of wss.clients) ws.terminate(); wss.close(); });

  function broadcast(obj) {
    const clients = [...wss.clients].filter((c) => c.readyState === 1 && refreshSocketUser(c));
    const s = JSON.stringify(typeof obj === 'function' ? obj() : obj);
    for (const client of clients) if (client.readyState === 1) client.send(s);
  }
  function publishBasePresence(baseId) {
    const participants = [...wss.clients].filter((c) => c.readyState === 1 && refreshSocketUser(c) && c.baseId === baseId).map((c) => ({
      username: c.user.username, displayName: c.displayName || c.user.username, role: c.user.role, x: c.baseCursor?.x ?? null, y: c.baseCursor?.y ?? null, avatar: c.baseAvatar || null,
    }));
    const message = JSON.stringify({ t: 'basePresence', baseId, participants });
    for (const client of wss.clients) if (client.readyState === 1 && client.baseId === baseId && refreshSocketUser(client)) client.send(message);
  }
  function publishShipPresence(shipId) {
    const participants = [...wss.clients].filter((c) => c.readyState === 1 && refreshSocketUser(c) && c.shipId === shipId).map((c) => ({
      username: c.user.username, displayName: c.displayName || c.user.username, x: c.shipPosition?.x ?? null, y: c.shipPosition?.y ?? null,
    }));
    broadcast({ t: 'shipPresence', shipId, participants });
  }
  function publishShipDrive(shipId) {
    broadcast(() => {
      const driver = shipDrivers.get(shipId);
      return { t: 'shipDrive', shipId, driver: driver?.user?.username || null, controls: driver?.shipControls || null };
    });
  }
  rust.on('status', () => broadcast({ t: 'status', status: statusObj(), servers: srvList(), info: rust.s.info, map: mapInfo() }));
  rust.on('snapshot', () => { for (const c of wss.clients) if (c.readyState === 1 && refreshSocketUser(c)) c.send(JSON.stringify(snapshot(c.user))); });
  rust.on('tick', () => broadcast({ t: 'tick', team: rust.s.team, markers: rust.s.markers, time: rust.s.time, timeUpdatedAt: rust.s.timeUpdatedAt, info: rust.s.info, cargoDock: rust.s.cargoDock, oilRigTimers: rust.s.oilRigTimers, ...(rust.s.shopsChanged ? { shops: rust.s.shops } : {}) }));
  rust.on('event', (e) => { broadcast({ t: 'event', event: e }); if (e.kind === 'track') broadcast({ t: 'tracked', players: trackedPlayers() }); });
  rust.on('device', (d) => broadcast({ t: 'device', device: publicDevice(d) }));
  rust.on('chat', (m) => broadcast({ t: 'chat', msg: m }));
  polls.on('change', () => broadcast({ t: 'polls', polls: polls.view() }));
  rust.on('clan', () => broadcast({ t: 'clan', clan: rust.clanView(), clanChat: rust.s.clanChat.slice(-50) }));
  rust.on('clanchat', (m) => broadcast({ t: 'clanchat', msg: m }));
  mapjob.on('update', (job) => broadcast({ t: 'mapjob', job }));
  mapjob.on('resources', () => broadcast({ t: 'resources' }));
  rust.on('camframe', (id, png) => { for (const c of wss.clients) if (c.cam === id && c.readyState === 1 && refreshSocketUser(c) && c.bufferedAmount < 2e6) c.send(png, { binary: true }); });

  return server;
}
