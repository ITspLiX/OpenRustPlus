import crypto from 'node:crypto';
import path from 'node:path';
import { JsonStore } from './store.js';
import { env, sessionSecret } from './config.js';
import { attachSteamId, STEAM_ID } from './steam-link.js';

export const ROLES = ['viewer', 'member', 'admin'];
const SECRET = sessionSecret();
const TTL = 7 * 24 * 3600 * 1000;
const users = new JsonStore(path.join(env.dataDir, 'users.json'), { users: [] });

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

export function bootstrapAdmin() {
  if (users.data.users.length) return;
  const pw = env.adminPassword || crypto.randomBytes(9).toString('base64url');
  addUser(env.adminUser, pw, 'admin');
  if (!env.adminPassword) console.log(`\n[auth] Erster Start – Admin-Login: ${env.adminUser} / ${pw}\n[auth] Bitte nach dem Login ändern.\n`);
}

export function addUser(username, password, role) {
  username = String(username || '').trim();
  if (!/^[\w.-]{2,32}$/.test(username)) throw new Error('Benutzername: 2–32 Zeichen (Buchstaben, Zahlen, . _ -)');
  if (String(password || '').length < 8) throw new Error('Passwort: mindestens 8 Zeichen');
  if (!ROLES.includes(role)) throw new Error('Ungültige Rolle');
  if (users.data.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) throw new Error('Benutzer existiert bereits');
  const salt = crypto.randomBytes(16).toString('hex');
  users.data.users.push({ username, salt, hash: hash(password, salt), role, created: Date.now() });
  users.save(true);
}

export function setPassword(username, password) {
  const u = users.data.users.find((x) => x.username === username);
  if (!u) throw new Error('Unbekannter Benutzer');
  if (String(password || '').length < 8) throw new Error('Passwort: mindestens 8 Zeichen');
  u.salt = crypto.randomBytes(16).toString('hex');
  u.hash = hash(password, u.salt);
  delete u.temporaryPassword;
  users.save(true);
}

export function setTemporaryPassword(username, password, expiresAt = Date.now() + 24 * 3600 * 1000) {
  const u = users.data.users.find((x) => x.username === username);
  if (!u) throw new Error('Unbekannter Benutzer');
  if (String(password || '').length < 8) throw new Error('Passwort: mindestens 8 Zeichen');
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error('Temporary password expiry must be in the future.');
  u.salt = crypto.randomBytes(16).toString('hex');
  u.hash = hash(password, u.salt);
  u.temporaryPassword = { expiresAt, usedAt: 0 };
  users.save(true);
}

export function setRole(username, role) {
  const u = users.data.users.find((x) => x.username === username);
  if (!u || !ROLES.includes(role)) throw new Error('Ungültig');
  if (u.role === 'admin' && role !== 'admin' && users.data.users.filter((x) => x.role === 'admin').length < 2) throw new Error('Der letzte Admin kann nicht herabgestuft werden');
  u.role = role;
  users.save(true);
}

export function deleteUser(username) {
  const u = users.data.users.find((x) => x.username === username);
  if (!u) return;
  if (u.role === 'admin' && users.data.users.filter((x) => x.role === 'admin').length < 2) throw new Error('Der letzte Admin kann nicht gelöscht werden');
  users.data.users = users.data.users.filter((x) => x !== u);
  users.save(true);
}

export const listUsers = () => users.data.users.map(({ username, role, created, steamId,discordId,discordName }) => ({ username, role, created, steamId: steamId || null,...(discordId?{discordId,discordName}:{}) }));
export function linkDiscordAccount(username,profile){
 if(!/^\d{17,20}$/.test(profile?.id||''))throw new Error('Invalid Discord identity.');
 const user=users.data.users.find(entry=>entry.username===username);if(!user)throw new Error('Unknown user.');
 if(users.data.users.some(entry=>entry.username!==username&&entry.discordId===profile.id))throw new Error('This Discord account is already linked to another ORP account. Sign in to that account instead.');
 if(user.discordId&&user.discordId!==profile.id)throw new Error('Unlink the current Discord account first.');
 user.discordId=profile.id;user.discordName=profile.name;users.save(true);
}
export function loginWithDiscord(profile){const user=users.data.users.find(entry=>entry.discordId===profile.id);if(!user)throw new Error('Sign in to your existing ORP account first and link Discord under Account. No duplicate account was created.');user.discordName=profile.name;users.save(true);return user;}
export function unlinkDiscordAccount(username){const user=users.data.users.find(entry=>entry.username===username);if(!user)throw new Error('Unknown user.');delete user.discordId;delete user.discordName;users.save(true);}
export function linkSteamAccount(username, steamId) { attachSteamId(users.data.users, username, steamId); users.save(true); }
export function loginWithSteam(steamId) {
  if (!STEAM_ID.test(steamId)) throw new Error('Invalid Steam identity.');
  const existing = users.data.users.find((u) => u.steamId === steamId);
  if (existing) return existing;
  let username = `steam_${steamId}`;
  if (users.data.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) username = `steam_${crypto.randomBytes(10).toString('hex')}`;
  addUser(username, crypto.randomBytes(32).toString('base64url'), 'viewer');
  linkSteamAccount(username, steamId);
  return users.data.users.find((u) => u.username === username);
}
export function unlinkSteamAccount(username) {
  const user = users.data.users.find((entry) => entry.username === username);
  if (!user) throw new Error('Unknown user.');
  delete user.steamId; delete user.steamLinkedAt; users.save(true);
}

export function login(username, password) {
  const u = users.data.users.find((x) => x.username.toLowerCase() === String(username || '').toLowerCase());
  if (!u) return null;
  if (u.temporaryPassword && (u.temporaryPassword.usedAt || Date.now() >= u.temporaryPassword.expiresAt)) return null;
  const salt = u?.salt || '00';
  const h = Buffer.from(hash(String(password || ''), salt), 'hex');
  const ok = u && crypto.timingSafeEqual(h, Buffer.from(u.hash, 'hex'));
  if (!ok) return null;
  if (u.temporaryPassword) {
    u.temporaryPassword.usedAt = Date.now();
    users.save(true);
    return { ...u, mustChangePassword: true };
  }
  return u;
}

export function makeToken(u) {
  const body = Buffer.from(JSON.stringify({ u: u.username, exp: Date.now() + TTL })).toString('base64url');
  return `${body}.${hmac(body)}`;
}

export function readToken(token) {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || hmac(body) !== sig) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp < Date.now()) return null;
    const u = users.data.users.find((x) => x.username === p.u); // Rolle immer live prüfen
    return u ? { username: u.username, role: u.role, steamId: u.steamId || null, mustChangePassword: !!u.temporaryPassword?.usedAt,...(u.discordId?{discordId:u.discordId,discordName:u.discordName}:{}) } : null;
  } catch { return null; }
}

export function cookieFrom(header, name = 'orp') {
  for (const part of String(header || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export const setCookie = (res, token) => res.setHeader('Set-Cookie',
  `orp=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${TTL / 1000}${env.secureCookie ? '; Secure' : ''}`);
export const clearCookie = (res) => res.setHeader('Set-Cookie', 'orp=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
export const roleAtLeast = (u, min) => u && ROLES.indexOf(u.role) >= ROLES.indexOf(min);

// einfache Brute-Force-Bremse pro IP
const fails = new Map();
export const loginBlocked = (ip) => (fails.get(ip)?.until || 0) > Date.now();
export function loginFailed(ip) {
  const f = fails.get(ip) || { n: 0, until: 0 };
  f.n++;
  if (f.n >= 8) { f.until = Date.now() + 10 * 60000; f.n = 0; }
  fails.set(ip, f);
}
export const loginOk = (ip) => fails.delete(ip);
