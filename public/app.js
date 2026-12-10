import { createScopedResource } from './scoped-resource.js';
import { captureFormFocus, restoreFormFocus } from './form-focus.js';
import { summarizeTeamStats } from './team-stats-summary.js';
import { sessionStillValid } from './session-recovery.js';
import { createMap, PALETTES, gridOf } from './map.js?v=player-dot-heading-r65';
import { THEMES, isTheme, themeColorScheme } from './theme-catalog.js';
import { measureRoute } from './map-measurement.js';
import { makeT } from './i18n.js';
import { FARMING_GROUPS } from './farming-categories.js';
import { mergeAccountIdentity } from './account-identity.js';
import { baseMapMismatch } from './base-map-identity.js';
import { gameClockState } from './game-clock.js';
import { buildConsoleBind, buildConsoleCommand, CONSOLE_ADMIN_COMMANDS, CONSOLE_CLIENT_COMMANDS } from './console-helper.js';
import { steamProfileUrl } from './steam-profile-url.js';
import { monumentGuideFor } from './monument-guides.js';

const lang = 'en';
let theme = 'system'; try { theme = localStorage.getItem('orp.theme') || 'system'; } catch { /* Standard */ }
if (!isTheme(theme)) theme = 'system';
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = themeColorScheme(theme);
const t = makeT(lang);
const errText = (j) => (j?.key ? t(j.key, j.vars) : t(j?.error || '')); // Server liefert für Meldungen mit Werten Schlüssel + Werte

const $ = (s) => document.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};

// ---------- English interface ----------
document.documentElement.lang = lang;
document.documentElement.dir = 'ltr';
for (const el of document.querySelectorAll('[title],[placeholder],[aria-label]')) for (const a of ['title', 'placeholder', 'aria-label']) if (el.hasAttribute(a)) el.setAttribute(a, t(el.getAttribute(a)));
$('#lb').textContent = t('Anmelden'); $('#logout').textContent = t('Abmelden');
for (const sel of document.querySelectorAll('select.theme-sel')) {
  for (const [value, label] of THEMES) sel.append(h('option', { value, selected: value === theme }, label));
  sel.onchange = () => changePreference('theme', sel.value);
}

// ---------- Icons & kleine UI-Bausteine ----------
const ICONS = {
  layers: '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
  flame: '<path d="M12 3c1 3.2 5 5.2 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4 0 2 1 3 2 3 0-3-1-5 1-9Z"/>',
  pin: '<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>',
  team: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  track: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1"/><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/>',
  genetics: '<path d="M7 3c0 4.5 10 5.5 10 9s-10 4.5-10 9M17 3c0 4.5-10 5.5-10 9s10 4.5 10 9M8.8 6.2h6.4m-8 5.8h9.6m-8 5.8h6.4"/>',
  device: '<path d="M9 18h6M10 22h4M8.5 14.5a7 7 0 1 1 7 0c-.8.5-1.3 1.4-1.5 2.5h-4c-.2-1.1-.7-2-1.5-2.5Z"/>',
  shop: '<path d="M3 10h18l-1.5-6h-15L3 10Z"/><path d="M5 10v10h14V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>',
  conveyor: '<path d="M3 7h18v10H3z"/><path d="M5 17v2m5-2v2m5-2v2m5-2v2M7 10h10v4H7z"/><path d="M9 10V8m6 2V8"/>',
  camera: '<path d="M14 5 12 3H8L6 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-6Z"/><circle cx="12" cy="12" r="4"/>',
  events: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  poll: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  clan: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
  settings: '<path d="M10 2.8h4l.5 2.1a7.5 7.5 0 0 1 1.7.8l2-.9 2 3.5-1.6 1.5a7.5 7.5 0 0 1 0 2.1l1.6 1.5-2 3.5-2-.9a7.5 7.5 0 0 1-1.7.8l-.5 2.1h-4l-.5-2.1a7.5 7.5 0 0 1-1.7-.8l-2 .9-2-3.5 1.6-1.5a7.5 7.5 0 0 1 0-2.1L3.8 8.3l2-3.5 2 .9a7.5 7.5 0 0 1 1.7-.8L10 2.8Z"/><circle cx="12" cy="10.9" r="2.6"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>', chevronRight: '<path d="m9 18 6-6-6-6"/>',
};
const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.innerHTML = ICONS[n]; return s; };
$('#settingsBtn').replaceChildren(icon('settings'));
$('#settingsBtn').onclick = () => {
  const open = $('#settingsPanel').classList.toggle('hidden') === false;
  $('#settingsBtn').setAttribute('aria-expanded', String(open));
};
document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('#settingsPanel') && !event.target.closest('#settingsBtn')) {
    $('#settingsPanel').classList.add('hidden'); $('#settingsBtn').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { $('#settingsPanel').classList.add('hidden'); $('#settingsBtn').setAttribute('aria-expanded', 'false'); }
});
const toolBtn = (id, ic, label) => { const b = $('#' + id); b.replaceChildren(icon(ic), ...(label ? [h('span', { class: 'lbl' }, label)] : [])); return b; };
const panelHead = (title, ic, onClose, extra) => h('div', { class: 'phead' }, icon(ic), h('h4', {}, title), extra, h('button', { class: 'x', title: t('Schließen'), onclick: onClose }, icon('close')));
const toggleRow = (label, checked, onchange) => h('label', { class: 'trow' }, h('span', { class: 'l' }, label), h('input', { type: 'checkbox', class: 'toggle', checked, onchange }));
const pill = (label, checked, onchange) => h('label', { class: 'pill' }, h('input', { type: 'checkbox', checked, onchange }), h('span', {}, label));
const gradientCss = (name) => `linear-gradient(90deg,${(PALETTES[name] || PALETTES.fire).map(([p, c]) => `${c} ${p * 100}%`).join(',')})`;
function jobText() {
  const j = S.resources.job || {};
  if (j.state === 'running') return '⏳ ' + (j.message || 'Loading farming map…');
  if (j.state === 'ok') return '✓ ' + (j.message || 'Farming map ready.');
  if (j.state === 'error') return '⚠ ' + (j.message || 'Farming map could not be loaded.');
  return S.resources.available ? t('Karte vorhanden ({src})', { src: S.resources.meta?.source === 'rustmaps' ? t('von RustMaps') : t('manuell hochgeladen') }) : t('Noch keine Karte geladen.');
}
const api = async (method, url, body) => {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/login') { showLogin(); throw new Error(t('Nicht angemeldet')); }
  if (!r.ok) throw new Error(errText(j) || r.statusText);
  return j;
};
async function changePreference(key, value) {
  try { localStorage.setItem('orp.theme', value); } catch { /* egal */ }
  theme = value; document.documentElement.dataset.theme = value; document.documentElement.style.colorScheme = themeColorScheme(value);
  if (S.me) { try { await api('PUT', '/api/preferences', { [key]: value }); } catch { /* Auswahl bleibt lokal verfügbar */ } }
}
async function syncPreferences() {
  if (!S.me) return;
  try {
    const p = await api('GET', '/api/preferences');
    if (!p.configured) { await api('PUT', '/api/preferences', { theme }); return; }
    const nextTheme = isTheme(p.theme) ? p.theme : 'system';
    const changed = nextTheme !== theme;
    try { localStorage.setItem('orp.theme', nextTheme); } catch { /* egal */ }
    if (changed) {
      theme = nextTheme; document.documentElement.dataset.theme = theme; document.documentElement.style.colorScheme = themeColorScheme(theme);
      for (const select of document.querySelectorAll('select.theme-sel')) select.value = theme;
    }
  } catch { /* Bestehende Sitzung bleibt nutzbar, wenn Präferenzen nicht geladen werden können */ }
}
const fail = (e) => toast(e.message, true);
const ago = (ts) => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? t('gerade eben') : m < 60 ? t('vor {m} Min', { m }) : t('vor {h} Std {m} Min', { h: Math.floor(m / 60), m: m % 60 }); };
const clock = (x) => `${String(Math.floor(x) % 24).padStart(2, '0')}:${String(Math.floor((x % 1) * 60)).padStart(2, '0')}`;
const fmtLeft = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? t('{d} T {h} Std', { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60) }) : m >= 60 ? t('{h} Std {m} Min', { h: Math.floor(m / 60), m: m % 60 }) : t('{m} Min', { m }); };

const S = { me: null, status: {}, servers: [], info: null, map: null, time: null, timeUpdatedAt: 0, timeReceivedAt: 0, team: { leader: null, members: [] }, teamProfiles: {}, tracked: [], markers: [], shops: [], cargoDock: { active: null }, oilRigTimers: { timers: {} }, devices: [],
  events: [], deaths: [], notes: [], bases: [], ships: [], chat: [], settings: {}, cats: [], demo: false, cameras: [], resources: { available: false }, items: 0,
  polls: { active: null, history: [] }, clan: null, clanChat: [] };
let ws, tab = 'team', map, wsRetry = 0;
let teamProfileKey = '', teamProfileRetryAt = 0, teamProfileRequest = 0;
let consoleMode = 'client', consoleSearch = '', craftSearch = '', craftResults = [], craftSelection = null, craftAmount = 1, craftSearchTimer;
let conveyorFilters = [], conveyorLoaded = false, conveyorLoadPromise = null, conveyorLoadError = '', conveyorQuery = '', conveyorContainerFilter = '', conveyorCollectionFilter = '', conveyorSort = 'popular', conveyorDraft = null, conveyorSearchTimer;
let conveyorCategoryFilter = [];
let consoleKeys = {}; try { consoleKeys = JSON.parse(localStorage.getItem('orp.console.keys') || '{}'); } catch { /* Use defaults. */ }
let consoleValues = {}; try { consoleValues = JSON.parse(localStorage.getItem('orp.console.values') || '{}'); } catch { /* Use safe defaults. */ }
let railCollapsed = false;
try { railCollapsed = localStorage.getItem('orp.railCollapsed') === '1'; } catch { /* default expanded */ }
function setRailCollapsed(value) {
  railCollapsed = !!value;
  $('#mapWrap').classList.toggle('rail-collapsed', railCollapsed);
  const button = $('#railToggle');
  button.replaceChildren(icon(railCollapsed ? 'chevronRight' : 'chevronLeft'));
  const label = railCollapsed ? 'Expand menu' : 'Collapse menu';
  button.title = label; button.setAttribute('aria-label', label);
  try { localStorage.setItem('orp.railCollapsed', railCollapsed ? '1' : '0'); } catch { /* layout remains usable */ }
}
setRailCollapsed(railCollapsed);
$('#railToggle').onclick = () => setRailCollapsed(!railCollapsed);
const can = (role) => ['viewer', 'member', 'admin'].indexOf(S.me?.role) >= ['viewer', 'member', 'admin'].indexOf(role);

$('#connectSetup').onclick = () => {
  const admin = can('admin');
  const dialog = h('dialog', { class: 'session-invite-dialog', 'aria-label': 'Windows Connect setup' },
    h('h2', {}, 'Connect your Rust account'),
    h('p', {}, 'Download and run OpenRustPlus-Setup.exe. The wizard installs Connect for your Windows user and adds a Start menu shortcut. Chrome or Edge is required; Node.js is included.'),
    h('p', { class: 'dim' }, `This download is configured for ${location.origin}.`),
    h('p', {}, admin
      ? 'After installing, open Admin and choose Connect Rust account. Continue in Connect, then pair your server from the in-game Rust+ menu.'
      : 'You can download Connect now. Linking a Rust account must be started by an administrator. Your Steam sign-in does not grant administrator access. Ask your installation administrator to complete setup.'),
    h('div', { class: 'row' },
      h('a', { class: 'connect-download-link', href: '/api/connect/download?format=installer', download: 'OpenRustPlus-Setup.exe' }, 'Download Windows installer (.exe)'),
      h('a', { href: '/api/connect/download?format=installer&checksum=1', download: 'OpenRustPlus-Setup.exe.sha256' }, 'SHA-256 checksum'),
      h('a', { href: '/api/connect/download', download: 'OpenRustPlus-Connect.zip' }, 'Portable ZIP')),
    h('div', { class: 'row' },
      admin ? h('button', { class: 'primary', onclick: () => { dialog.close(); if (tab === 'cams') closeCam(); tab = 'admin'; renderTabs(); renderTab(); } }, 'Open Admin setup') : null,
      h('button', { onclick: () => dialog.close() }, 'Close')));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog); dialog.showModal();
};

// ---------- Login ----------
const inviteCode = new URLSearchParams(location.hash.slice(1)).get('invite');
if (inviteCode && /^[\w-]{43}$/.test(inviteCode)) {
  sessionStorage.setItem('orp.sessionInvite', inviteCode);
  history.replaceState(null, '', location.pathname + location.search);
}
$('#addToSession').onclick = async () => {
  try {
    const ticket = await api('POST', '/api/session-invites', {});
    const link = h('input', { readonly: true, value: ticket.url, 'aria-label': 'Session invitation link', style: 'width:100%;box-sizing:border-box' });
    const message = h('p', { class: 'dim', role: 'status' }, `Expires ${new Date(ticket.expiresAt).toLocaleString()}.`);
    const dialog = h('dialog', { class: 'session-invite-dialog' },
      h('h2', {}, 'Add to Session'),
      h('p', {}, 'Anyone with this single-use link can sign in and accept member access to your shared dashboard.'), link, message,
      h('div', { class: 'row' },
        h('button', { onclick: async () => { try { await navigator.clipboard.writeText(ticket.url); message.textContent = 'Invitation link copied.'; } catch { link.focus(); link.select(); message.textContent = 'Press Ctrl+C to copy the selected link.'; } } }, 'Copy link'),
        h('button', { onclick: async () => { try { await api('DELETE', `/api/session-invites/${encodeURIComponent(ticket.id)}`); dialog.close(); toast('Invitation revoked.', 'ok'); } catch (error) { message.textContent = error.message; } } }, 'Revoke link'),
        h('button', { onclick: () => dialog.close() }, 'Done')));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog); dialog.showModal();
  } catch (error) { toast(error.message, true); }
};
$('#manageSessionLinks').onclick = async () => {
  try {
    const { invitations } = await api('GET', '/api/session-invites');
    const list = h('div');
    const message = h('p', { role: 'status' }, invitations.length ? '' : 'No active session invitations.');
    const dialog = h('dialog', { class: 'session-invite-dialog' }, h('h2', {}, 'Session links'),
      h('p', {}, 'Unused links can be revoked here. Accepted invitations are managed through user roles in Admin.'), list, message,
      h('button', { onclick: () => dialog.close() }, 'Done'));
    for (const invite of invitations) {
      const row = h('div', { class: 'row' }, h('span', {}, `From ${invite.invitedBy} · Expires ${new Date(invite.expiresAt).toLocaleString()}`),
        h('button', { onclick: async () => {
          try { await api('DELETE', `/api/session-invites/${encodeURIComponent(invite.id)}`); row.remove(); message.textContent = list.children.length ? 'Invitation revoked.' : 'No active session invitations.'; }
          catch (error) { message.textContent = error.message; }
        } }, 'Revoke'));
      list.append(row);
    }
    dialog.addEventListener('close', () => dialog.remove(), { once: true }); document.body.append(dialog); dialog.showModal();
  } catch (error) { toast(error.message, true); }
};
async function acceptPendingSessionInvite() {
  const code = sessionStorage.getItem('orp.sessionInvite');
  if (!code) return;
  if (!confirm('Join this shared dashboard as a member? Members can use shared server controls.')) { sessionStorage.removeItem('orp.sessionInvite'); return; }
  try {
    const result = await api('POST', '/api/session-invites/accept', { code });
    S.me.role = result.role; sessionStorage.removeItem('orp.sessionInvite');
    toast('You joined the session.', 'ok'); renderTabs(); connect();
  } catch (error) { sessionStorage.removeItem('orp.sessionInvite'); toast(error.message, true); }
}
function showLogin() { composingForm = false; deferredFormRender = false; connectUsersResource.reset(); statsWidgetResource.reset(); $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); ws?.close(); }
$('#lb').onclick = async () => {
  try { S.me = await api('POST', '/api/login', { username: $('#lu').value, password: $('#lp').value }); $('#lp').value = ''; start(); }
  catch (e) { $('#le').textContent = e.message; }
};
$('#lp').onkeydown = (e) => { if (e.key === 'Enter') $('#lb').click(); };
$('#steamLogin').onclick = async () => {
  $('#steamLogin').disabled = true;
  try { const result = await api('POST', '/api/login/steam/start', {}); location.assign(result.url); }
  catch (error) { $('#le').textContent = error.message; $('#steamLogin').disabled = false; }
};
$('#discordLogin').onclick=async()=>{try{const result=await api('POST','/api/login/discord/start',{});location.assign(result.url);}catch(error){$('#le').textContent=error.message;}};
if(new URLSearchParams(location.search).has('discordError'))$('#le').textContent=new URLSearchParams(location.search).get('discordError');
$('#forcePasswordForm').onsubmit = async (event) => {
  event.preventDefault();
  const error = $('#forcePasswordError'), next = $('#newPassword').value;
  error.textContent = '';
  if (next.length < 8) { error.textContent = 'Use at least 8 characters.'; return; }
  if (next !== $('#confirmPassword').value) { error.textContent = 'The passwords do not match.'; return; }
  try {
    await api('POST', '/api/me/password', { new: next });
    S.me = await api('GET', '/api/me');
    $('#forcePasswordForm').classList.add('hidden'); $('#loginForm').classList.remove('hidden');
    $('#newPassword').value = ''; $('#confirmPassword').value = '';
    start();
  } catch (e) { error.textContent = e.message; }
};
if (new URLSearchParams(location.search).has('steamLoginError')) $('#le').textContent = 'Steam sign-in failed or expired. Please try again.';
$('#logout').onclick = async () => { await api('POST', '/api/logout'); showLogin(); };

// ---------- Start / WebSocket ----------
async function boot() { try { S.me = await api('GET', '/api/me'); start(); } catch { showLogin(); } }
function start() {
  if (S.me.mustChangePassword) {
    $('#app').classList.add('hidden'); $('#login').classList.remove('hidden');
    $('#loginForm').classList.add('hidden'); $('#forcePasswordForm').classList.remove('hidden');
    return;
  }
  $('#forcePasswordForm').classList.add('hidden'); $('#loginForm').classList.remove('hidden');
  $('#addToSession').classList.toggle('hidden', S.me.role !== 'admin');
  $('#manageSessionLinks').classList.toggle('hidden', S.me.role !== 'admin');
  void acceptPendingSessionInvite();
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  void syncPreferences();
  if (!map) initMap();
  renderTabs(); connect();
}
function connect() {
  ws?.close();
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { wsRetry = 0; };
  ws.binaryType = 'blob';
  ws.onmessage = (e) => { if (typeof e.data !== 'string') return camFrame(e.data); handle(JSON.parse(e.data)); };
  const socket = ws;
  socket.onclose = async (event) => {
    if (socket !== ws || $('#app').classList.contains('hidden')) return;
    const valid = await sessionStillValid(event.code);
    if (socket !== ws || $('#app').classList.contains('hidden')) return;
    if (!valid) { showLogin(); $('#le').textContent = 'Your session ended. Please sign in again.'; return; }
    setTimeout(() => { if (socket === ws && !$('#app').classList.contains('hidden')) connect(); }, Math.min(10000, 1000 * ++wsRetry));
  };
}
let lastSocketMessage = Date.now();
function resumeDashboard() {
  if (document.hidden || $('#app').classList.contains('hidden')) return;
  map?.invalidate();
  if (!ws || ws.readyState > 1 || Date.now() - lastSocketMessage > 45000) connect();
}
document.addEventListener('visibilitychange', resumeDashboard);
window.addEventListener('pageshow', resumeDashboard);
window.addEventListener('online', resumeDashboard);
function handle(m) {
  lastSocketMessage = Date.now();
  const previousMap = JSON.stringify([S.status?.serverId, S.info?.seed, S.info?.mapSize, S.info?.wipeTime, S.info?.map]);
  switch (m.t) {
    case 'snap': { map.clearResCache(); const rest = { ...m }; delete rest.t; if (rest.me) rest.me = mergeAccountIdentity(S.me, rest.me); Object.assign(S, rest); S.timeReceivedAt = S.time ? Date.now() : 0; S.map = m.map; map.invalidate(); loadResources(); tourAuto(); break; }
    case 'status': {
      S.status = m.status; S.servers = m.servers;
      if ('info' in m) S.info = m.info;
      if ('map' in m) S.map = m.map;
      if (m.status.state !== 'connected') { resourceInfoRequest++; S.map = null; S.time = null; S.timeUpdatedAt = 0; S.timeReceivedAt = 0; S.team = { leader: null, members: [] }; S.teamProfiles = {}; teamProfileKey = ''; teamProfileRequest++; S.markers = []; S.shops = []; S.cargoDock = { active: null }; S.oilRigTimers = { timers: {} }; S.resources = { available: false }; map.clearResCache(); }
      map.invalidate(); break;
    }
    case 'tick': S.team = m.team; S.markers = m.markers; S.time = m.time; if (m.timeUpdatedAt && m.timeUpdatedAt !== S.timeUpdatedAt) S.timeReceivedAt = Date.now(); S.timeUpdatedAt = m.timeUpdatedAt || S.timeUpdatedAt; if (m.info) S.info = m.info; if (m.shops) S.shops = m.shops; if ('cargoDock' in m) S.cargoDock = m.cargoDock; if ('oilRigTimers' in m) S.oilRigTimers = m.oilRigTimers; map.invalidate(); break;
    case 'event': S.events.unshift(m.event); S.events.length = Math.min(S.events.length, 100); notify(m.event); break;
    case 'tracked': S.tracked = m.players || []; break;
    case 'device': { const i = S.devices.findIndex((d) => d.entityId === m.device.entityId); if (i >= 0) S.devices[i] = m.device; else S.devices.push(m.device); map.invalidate(); break; }
    case 'chat': S.chat.push(m.msg); if (S.chat.length > 100) S.chat.shift(); break;
    case 'notes': S.notes = m.notes; map.invalidate(); break;
    case 'bases': S.bases = m.bases; map.invalidate(); renderTab('bases'); break;
    case 'basePlan': { const base = S.bases.find((b) => b.id === m.baseId); if (base) base.plan = m.plan; map.invalidate(); break; }
    case 'settings': S.settings = m.settings; break;
    case 'cameras': S.cameras = m.cameras; break;
    case 'polls': S.polls = m.polls; break;
    case 'clan': S.clan = m.clan; S.clanChat = m.clanChat; break;
    case 'clanchat': S.clanChat.push(m.msg); if (S.clanChat.length > 100) S.clanChat.shift(); break;
    case 'mapjob': S.resources.job = m.job; if (!$('#heatPanel').classList.contains('hidden')) buildHeatPanel(); { const e = $('#mapjobMsg'); if (e) e.textContent = jobText(); } break;
    case 'resources': map?.clearResCache(); loadResources(); break;
    case 'camInfo': camState = { id: m.id, info: m.info }; updateCamUI(); break;
    case 'camError': toast(errText(m), true); camState = null; updateCamUI(); break;
    case 'builderInvitation': toast(`Builder invitation: ${m.name}. Open Account to accept.`, 'ok'); break;
  }
  if (m.t === 'snap' || m.t === 'tick') syncTeamProfiles();
  renderHeader();
  if (previousMap !== JSON.stringify([S.status?.serverId, S.info?.seed, S.info?.mapSize, S.info?.wipeTime, S.info?.map])) {
    if (mode?.moveBase) setMode(null);
    map.invalidate();
    if (tab === 'bases') renderTab('bases');
  }
  if (!(m.t === 'tick' && ['devices', 'admin'].includes(tab) && document.activeElement?.closest('#tabBody'))) renderTab(m.t === 'event' || m.t === 'tracked' ? 'tick' : m.t);
}

// ---------- Ressourcen-Info ----------
let resourceInfoRequest = 0;
async function loadResources() {
  const request = ++resourceInfoRequest, serverId = S.status.serverId;
  let resources;
  try { resources = await api('GET', '/api/resources'); } catch { resources = { available: false }; }
  if (request !== resourceInfoRequest || S.status.serverId !== serverId) return;
  S.resources = resources;
  if (map) { buildHeatPanel(); map.reloadHeat(); map.invalidate(); }
}

async function syncTeamProfiles() {
  const ids = [...new Set((S.team.members || []).map((member) => String(member.steamId)).filter((id) => /^7656119\d{10}$/.test(id)))].slice(0, 8);
  const key = ids.join(',');
  if (!key) { teamProfileKey = ''; S.teamProfiles = {}; return; }
  if (key === teamProfileKey && Date.now() < teamProfileRetryAt) return;
  if(key!==teamProfileKey)S.teamProfiles={};
  teamProfileKey = key; teamProfileRetryAt = Date.now() + 300000;
  const request = ++teamProfileRequest;
  try {
    const result = await api('GET', `/api/team/profiles?ids=${encodeURIComponent(key)}`);
    if (request !== teamProfileRequest || key !== S.team.members.map((member) => String(member.steamId)).filter((id) => /^7656119\d{10}$/.test(id)).slice(0, 8).join(',')) return;
    S.teamProfiles = Object.fromEntries(result.profiles.map((profile) => [profile.steamId, profile]));
    if(result.profiles.some(profile=>!profile.avatar))teamProfileRetryAt=Date.now()+30000;
    if (tab === 'team') renderTab('teamProfiles');
  } catch { teamProfileRetryAt = Date.now() + 30000; }
}

// ---------- Header ----------
function renderHeader() {
  const st = S.status.state || 'idle', names = { connected: t('verbunden'), connecting: t('verbinde…'), reconnecting: t('neu verbinden…'), idle: t('nicht verbunden') };
  $('#hServer').replaceChildren(h('span', { class: `dot ${st}` }), S.info?.name || S.servers.find(server => server.id === S.status.serverId)?.name || t('Kein Server'), ' ', h('span', { class: 'dim' }, `(${names[st] || st}${S.status.error && st !== 'connected' ? `: ${t(S.status.error)}` : ''})`), S.status.sendsAs ? h('span', { class: 'dim', title: t('Chat-Antworten erscheinen unter diesem Namen') }, ` · ${t('Bot sendet als „{name}“', { name: S.status.sendsAs })}${S.status.account ? ` (${S.status.account})` : ''}`) : '');
  $('#hUser').textContent = S.me ? `${S.me.displayName || S.me.username} (${S.me.role})` : '';
  $('#overlayMsg').textContent = S.map ? '' : (st === 'idle' ? t('Kein Rust-Server verbunden. Als Admin unter „Admin“ einen Server koppeln.') : t('Lade Karte…'));
}

// ---------- Toasts / Ton ----------
let audioCtx;
function beep() { try { audioCtx ||= new AudioContext(); const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.connect(g); g.connect(audioCtx.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(audioCtx.currentTime + 0.4); } catch { /* egal */ } }
function toast(text, kind = false) { const el = h('div', { class: `toast glass ${kind === true || kind === 'bad' ? 'bad' : kind === 'ok' ? 'ok' : ''}` }, text); $('#toasts').append(el); setTimeout(() => el.remove(), 7000); }
function notify(e) { toast(e.text, e.kind === 'alarm'); if (e.kind === 'alarm' && $('#sound').checked) beep(); }
$('#sound').checked = localStorage.getItem('orp.sound') === '1';
$('#sound').onchange = (e) => localStorage.setItem('orp.sound', e.target.checked ? '1' : '0');

// ---------- Map ----------
let mode = null, measureStart = null; // 'note' | 'base' | 'measure' | {place: entityId}
function initMap() {
  map = createMap($('#map'), S, {
    onClick: async (x, y, hit) => {
      if (mode === 'measure') {
        if (!measureStart) { measureStart = { x, y }; map.setMeasurement({ from: measureStart, to: measureStart }); toast('Select the end point. Escape cancels.'); }
        else {
          const to = { x, y }, route = measureRoute(measureStart, to);
          map.setMeasurement({ from: measureStart, to });
          $('#measureValue').textContent = `${Math.round(route.distance).toLocaleString()} m · bearing ${Math.round(route.bearing)}°\n${gridOf(measureStart.x, measureStart.y, S.info.mapSize)} → ${gridOf(x, y, S.info.mapSize)} · straight line`;
          $('#measureResult').classList.remove('hidden'); measureStart = null; setMode(null);
        }
      }
      else if (mode === 'note') { const text = prompt(t('Text für die Notiz:')); if (text !== null) api('POST', '/api/notes', { x, y, text }).catch(fail); setMode(null); }
      else if (mode === 'base') {
        const name = prompt(t('Base name'));
        if (name?.trim()) {
          const description = prompt(t('Base description')) || '';
          try { await api('POST', '/api/bases', { name, description, x, y }); toast(t('Shared base added'), 'ok'); tab = 'bases'; renderTabs(); renderTab(); }
          catch (e) { fail(e); }
        }
        setMode(null);
      }
      else if (mode?.moveBase) {
        try { await api('PATCH', '/api/bases/' + encodeURIComponent(mode.moveBase), { x, y, rebindCurrentMap: true }); toast('Base position updated.', 'ok'); }
        catch (e) { fail(e); }
        setMode(null);
      }
      else if (mode?.place) { api('PATCH', `/api/devices/${mode.place}`, { x, y }).catch(fail); setMode(null); }
      else if (hit?.monumentToken) showMonumentGuide(hit.monumentToken);
    },
    onNoteDelete: (id) => { if (can('member') && confirm(t('Notiz löschen?'))) api('DELETE', `/api/notes/${id}`).catch(fail); },
    onBaseDelete: (id) => { if (can('member') && confirm(t('Remove this shared base?'))) api('DELETE', `/api/bases/${id}`).catch(fail); },
    onCursor: (g) => { $('#cursorGrid').textContent = g || ''; $('#coord').classList.toggle('hidden', !g); },
    onTip: (t, x, y) => { const tip = $('#tip'); if (!t) return tip.classList.add('hidden'); tip.textContent = t.t; tip.style.left = x + 14 + 'px'; tip.style.top = y + 14 + 'px'; tip.classList.remove('hidden'); },
    onFollow: () => renderTab('team'),
    onCalloutSaved: () => toast('Callout position saved for this map.', 'ok'),
    onCalloutError: fail,
  });
  $('#mapSourceSelect').value = map.mapSource;
  $('#mapSourceSelect').onchange = (event) => map.setMapSource(event.target.value);
  toolBtn('bLayers', 'layers', t('Ebenen')).onclick = () => togglePanel('layersPanel');
  toolBtn('bHeat', 'flame', 'Heatmap').onclick = () => togglePanel('heatPanel');
  $('#bMeasure').onclick = () => { map.setMeasurement(null); measureStart = null; $('#measureResult').classList.add('hidden'); setMode(mode === 'measure' ? null : 'measure'); if (mode) toast('Measure distance: select two points on the map.'); };
  $('#copyMeasure').onclick = () => copyDashboardText($('#measureValue').textContent);
  $('#clearMeasure').onclick = () => { map.setMeasurement(null); $('#measureResult').classList.add('hidden'); };
  toolBtn('bNote', 'pin', t('Notiz')).onclick = () => setMode(mode === 'note' ? null : 'note');
  toolBtn('bBase', 'home', t('Add base on map')).onclick = () => setMode(mode === 'base' ? null : 'base');
  toolBtn('bZoomIn', 'plus').onclick = () => map.zoomBy(1.4);
  toolBtn('bZoomOut', 'minus').onclick = () => map.zoomBy(1 / 1.4);
  toolBtn('bFit', 'fit').onclick = () => map.fit();
  buildLayersPanel(); buildHeatPanel();
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode) setMode(null); });
function showMonumentGuide(token) {
  const name = String(token || '').replace(/_display_name$/i, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const guide = monumentGuideFor(token);
  const dialog = h('dialog', { class: 'monument-guide-dialog', 'aria-label': `${name} puzzle guide` });
  const close = () => dialog.close();
  const cards = guide?.keycards?.length
    ? guide.keycards.map((card) => h('span', { class: `guide-keycard ${card.toLowerCase()}` }, `${card} Keycard`))
    : [h('span', { class: 'guide-keycard unknown' }, 'No card data')];
  const steps = guide?.steps?.length ? h('ol', {}, guide.steps.map((step) => h('li', {}, step))) : h('p', { class: 'dim' }, 'No puzzle route is listed for this monument in the current quick-guide data.');
  dialog.append(
    h('div', { class: 'guide-heading' }, h('div', {}, h('div', { class: 'guide-kicker' }, 'MONUMENT QUICK GUIDE'), h('h2', {}, name)), h('button', { class: 'x', type: 'button', 'aria-label': 'Close guide', onclick: close }, icon('close'))),
    h('p', { class: 'guide-summary' }, guide?.summary || 'No verified card or fuse requirements are available for this monument yet.'),
    h('div', { class: 'guide-facts' },
      h('div', {}, h('span', { class: 'guide-label' }, 'KEYCARDS'), h('div', { class: 'guide-chips' }, cards)),
      h('div', {}, h('span', { class: 'guide-label' }, 'ELECTRIC FUSES'), h('strong', {}, guide?.fuses == null ? 'Check guide' : guide.fuses === 0 ? 'None' : String(guide.fuses)))),
    h('h3', {}, 'What to do'), steps,
    guide?.note ? h('p', { class: 'guide-note' }, guide.note) : null,
    h('div', { class: 'guide-sources' },
      h('a', { href: guide?.source || 'https://eip.gg/rust/?type=guides', target: '_blank', rel: 'noopener noreferrer' }, `Open ${guide?.sourceName || 'EIP Rust guide index'} ↗`),
      h('a', { href: 'https://wiki.facepunch.com/rust/map', target: '_blank', rel: 'noopener noreferrer' }, 'Official Facepunch Rust Wiki ↗')),
  );
  dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog); dialog.showModal();
}
function setMode(m) { if (mode === 'measure' && measureStart) { measureStart = null; map?.setMeasurement(null); } mode = m; $('#bMeasure').classList.toggle('on', m === 'measure'); $('#bNote').classList.toggle('on', m === 'note'); $('#bBase').classList.toggle('on', m === 'base'); $('#map').style.cursor = m ? 'crosshair' : ''; if (m?.place) toast(t('Klicke auf die Karte, um das Gerät zu platzieren')); }
function togglePanel(id, force) {
  for (const p of ['layersPanel', 'heatPanel']) $('#' + p).classList.toggle('hidden', p !== id || (force === undefined ? !$('#' + p).classList.contains('hidden') : !force));
  $('#bLayers').classList.toggle('on', !$('#layersPanel').classList.contains('hidden'));
  $('#bHeat').classList.toggle('on', !$('#heatPanel').classList.contains('hidden') || map.heat.on);
}
function updateLegend() {
  const l = $('#legend'), H = map.heat; l.classList.toggle('hidden', !H.on || !S.resources.available || !H.res.length);
  l.replaceChildren(h('div', {}, 'Spawn suitability'), h('div', { class: 'bar', style: `background:${gradientCss(H.palette)}` }), h('div', { class: 'ends' }, h('span', {}, 'Lower'), h('span', {}, 'Higher')));
}

async function createMapSyncCode(targetId) {
  if (!can('admin')) return toast('An admin must sync the Rust map.', true);
  if (S.demo) return toast('The demo has no paired Rust server. Use a real connected server.', true);
  if (!S.info?.mapSize || S.info?.seed == null) return toast('Connect a Rust server before syncing its map.', true);
  const target = document.getElementById(targetId); if (!target) return;
  target.replaceChildren(h('div', { class: 'dim' }, 'Creating a short-lived code…'));
  try {
    const ticket = await api('POST', '/api/resources/map-sync-code', {});
    const launchUrl = `openrustplus://mapsync?app=${encodeURIComponent(location.origin)}&code=${encodeURIComponent(ticket.code)}`;
    const field = h('input', { readonly: true, value: ticket.code, 'aria-label': 'One-time map sync code' });
    const launch = h('button', { class: 'primary', onclick: () => { location.href = launchUrl; } }, 'Open Connect and fetch map');
    const copy = h('button', { onclick: async () => {
      try { await navigator.clipboard.writeText(ticket.code); toast('Map sync code copied. Paste it into OpenRustPlus Connect.', 'ok'); }
      catch { field.focus(); field.select(); toast('Select the code and press Ctrl+C to copy.'); }
    } }, 'Copy code');
    const expiry = Math.max(1, Math.ceil((ticket.expiresAt - Date.now()) / 60_000));
    target.replaceChildren(h('div', { class: 'box col' },
      h('b', {}, 'Automatic map sync with Connect'),
      h('div', { class: 'dim' }, `Connect scans your installed Steam libraries and uploads only the map matching this server (${ticket.mapSize}, seed ${ticket.seed}). Open the installed Connect app to continue. This request expires in about ${expiry} minutes.`),
      h('div', { class: 'row' }, launch)));
  } catch (error) {
    target.replaceChildren();
    fail(error);
  }
}

const LAYER_NAMES = { players: t('Spieler'), names: t('Namen'), events: t('Events (Cargo, Heli …)'), devices: t('Smart-Geräte'), notes: t('Notizen'), bases: t('Bases'), deaths: t('Tode (letzte 10)'), monuments: t('Monumente'), callouts: 'Callouts', referenceCallouts: 'Other callouts · reference positions', grid: t('Raster') };
function buildLayersPanel() {
  const p = $('#layersPanel');
  p.replaceChildren(panelHead(t('Ebenen'), 'layers', () => togglePanel('layersPanel', false)),
    ...Object.entries(LAYER_NAMES).map(([k, n]) => toggleRow(n, map.layers[k], (e) => map.setLayer(k, e.target.checked))));
  if (can('admin')) p.append(toggleRow('Calibrate callouts · drag labels', !!map.editCallouts, (event) => {
    map.editCallouts = event.target.checked;
    if (map.editCallouts) toast('Zoom in until labels appear, then drag a label onto its building. Positions save automatically for this server and wipe.');
  }));
  if (can('admin')) p.append(h('button', { onclick: async (event) => {
    if (!confirm('Reset all manually calibrated callouts for this server and map? Default positions will be restored.')) return;
    const button = event.currentTarget; button.disabled = true;
    try { const result = await map.resetCallouts(); toast(`${result.removed} callout adjustments reset.`, 'ok'); buildLayersPanel(); }
    catch (error) { fail(error); }
    finally { button.disabled = false; }
  } }, 'Reset callout calibration'));
}
function buildHeatPanel() {
  const p = $('#heatPanel'), H = map.heat;
  const set = (patch, refetch) => { map.setHeat(patch, refetch); $('#bHeat').classList.toggle('on', H.on || !p.classList.contains('hidden')); updateLegend(); };
  const slider = (label, key, min, max, step) => h('label', { class: 'slider' }, h('div', { class: 'row' }, label, h('b', { id: 'hv-' + key }, H[key])),
    h('input', { type: 'range', min, max, step, value: H[key], oninput: (e) => { $('#hv-' + key).textContent = e.target.value; set({ [key]: Number(e.target.value) }); } }));
  const resPart = S.resources.available
    ? [h('div', { class: 'hint' }, t('Zeigt, wo etwas spawnen kann (Spielregeln × Kartenebenen) – nicht aktuelle Positionen.')),
       ...Object.entries(FARMING_GROUPS).flatMap(([label, ids]) => {
         const categories = S.resources.cats.filter((c) => ids.includes(c.id));
         return categories.length ? [h('div', { class: 'sec' }, label), h('div', { class: 'chips' }, categories.map((c) => pill(t(c.label), H.res.includes(c.id), (e) => set({ res: e.target.checked ? [...new Set([...H.res, c.id])] : H.res.filter((x) => x !== c.id) }, true))))] : [];
       }),
       h('button', { onclick: () => { set({ res: [] }, true); buildHeatPanel(); } }, 'Clear selection')]
    : [h('div', { class: 'box', id: 'resBox' }, jobText(), S.resources.job?.state === 'error' || !S.resources.job?.state || S.resources.job.state === 'idle'
        ? h('div', { class: 'col', style: 'margin-top:8px' },
          h('div', { class: 'hint' }, can('admin') ? 'Open Connect here to scan your local Steam libraries. The browser cannot read protected Steam folders directly. RustMaps images do not include spawn data.' : 'An admin can sync the matching local Rust map through OpenRustPlus Connect.'),
          can('admin') ? h('button', { class: 'primary', onclick: () => createMapSyncCode('heatMapSyncCode') }, 'Fetch matching .map file with Connect') : null,
          can('admin') ? h('div', { id: 'heatMapSyncCode', class: 'col' }) : null) : null)];
  p.replaceChildren(
    panelHead('Farming heatmap', 'flame', () => togglePanel('heatPanel', false), h('input', { type: 'checkbox', class: 'toggle', checked: H.on, disabled: !S.resources.available, title: S.resources.available ? t('Heatmap an/aus') : 'Load the matching .map file to enable farming layers', onchange: (e) => set({ on: e.target.checked }, true) })),
    h('p', { class: 'hint' }, 'Resource and animal spawn suitability, not live entity locations. A map image alone does not contain spawn data; the server’s matching .map file is required.'),
    h('div', { class: 'sec' }, t('Spawn-Gebiete')), ...resPart,
    ...(S.resources.available ? [
    h('div', { class: 'sec' }, t('Darstellung')),
    slider(t('Intensität'), 'intensity', 0.2, 5, 0.1), slider(t('Deckkraft'), 'opacity', 0.1, 1, 0.05),
    h('div', { class: 'swatches' }, Object.keys(PALETTES).map((k) => h('button', { class: `sw2 ${H.palette === k ? 'on' : ''}`, title: k, style: `background:${gradientCss(k)}`, onclick: () => { set({ palette: k }); buildHeatPanel(); } })))
    ] : []),
  );
  $('#bHeat').classList.toggle('on', H.on || !p.classList.contains('hidden'));
  updateLegend();
}
// ---------- Shared bases ----------
async function uploadBaseScreenshot(baseId, file, input) {
  try {
    const res = await fetch(`/api/bases/${baseId}/screenshots`, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || t('Screenshot upload failed'));
    toast(t('Screenshot uploaded'), 'ok');
  } catch (e) { fail(e); }
  finally { if (input) input.value = ''; }
}
function renderBases() {
  const bases = S.bases || [];
  if (!S.status.serverId) return [h('div', { class: 'dim' }, t('Connect to a Rust server to view or add shared bases.'))];
  return [
    h('div', { class: 'dim' }, t('Shared with everyone on this OpenRustPlus server. Add up to 10 bases per Rust server, with up to 5 reference screenshots each.')),
    h('button', { class: 'primary', onclick: () => { tab = 'team'; renderTabs(); renderTab(); toast(t('Choose the base marker on the map, then click its location.'), 'ok'); } }, t('Add base on map')),
    ...(!bases.length ? [h('div', { class: 'item dim' }, t('No shared bases yet. Add one from the map toolbar.'))] : bases.map((b) => h('div', { class: 'item base-card' },
      h('div', { class: 'top' }, h('span', { class: 'name' }, b.name), h('button', { disabled: baseMapMismatch(b, S.info), onclick: () => map?.center(b.x, b.y) }, t('Show on map')),
        can('member') ? h('button', { onclick: async () => {
          const name = prompt(t('Base name'), b.name); if (name == null || !name.trim()) return;
          const description = prompt(t('Base description'), b.description || ''); if (description == null) return;
          try { await api('PATCH', `/api/bases/${b.id}`, { name, description }); toast(t('Shared base updated'), 'ok'); } catch (e) { fail(e); }
        } }, t('Edit')) : null,
        can('member') ? h('button', { onclick: () => { setMode({ moveBase: b.id }); toast('Click the new base position on the map. Press Escape to cancel.'); } }, 'Move on map') : null,
        can('member') ? h('button', { onclick: () => confirm(t('Remove this shared base?')) && api('DELETE', `/api/bases/${b.id}`).catch(fail) }, t('Remove')) : null),
      baseMapMismatch(b, S.info) ? h('div', { class: 'hint' }, 'Saved for a different map or wipe. Its marker is hidden. Use Move on map to reuse this plan here; screenshots and pieces are preserved.') : null,
      b.description ? h('div', { class: 'dim' }, b.description) : null,
      h('div', { class: 'hint' }, `${t('Grid')}: ${gridOf(b.x, b.y, b.mapSize)} · ${t('Added by')} ${b.createdBy || 'unknown'}`),
      h('div', { class: 'base-photos' }, ...(b.screenshots || []).map((s) => h('div', { class: 'base-photo' },
        h('a', { href: `/api/bases/${b.id}/screenshots/${s.id}`, target: '_blank', rel: 'noreferrer' }, h('img', { src: `/api/bases/${b.id}/screenshots/${s.id}`, alt: `${b.name} reference` })),
        can('member') ? h('button', { onclick: () => confirm(t('Remove this screenshot?')) && api('DELETE', `/api/bases/${b.id}/screenshots/${s.id}`).catch(fail) }, t('Remove')) : null))),
      can('member') ? h('label', { class: 'col hint' }, t('Reference screenshot (JPEG, PNG or WebP; up to 1 MB)'), h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', disabled: (b.screenshots || []).length >= 5, onchange: (e) => e.target.files?.[0] && uploadBaseScreenshot(b.id, e.target.files[0], e.target) })) : null)))
  ];
}

// ---------- Tabs ----------
const TABS = [['team', 'Team', 'team'], ['stats', 'Team Stats', 'poll'], ['devices', 'Devices', 'device'], ['bases', 'Bases', 'home'], ['conveyor', 'Conveyor Filters', 'conveyor'], ['cams', 'Cameras', 'camera'], ['events', 'Events', 'events'], ['track', 'Track', 'track'], ['players', 'Server Players', 'team'], ['genetics', 'Genetics Lab', 'genetics'], ['console', 'Console Helper', 'terminal'], ['polls', 'Polls', 'poll'], ['clan', 'Clan', 'clan'], ['chat', 'Chat', 'chat'], ['admin', 'Admin', 'settings']];
function openCommandSearch() {
  if (!S.me || document.querySelector('.command-dialog')) return;
  const dialog = h('dialog', { class: 'command-dialog', 'aria-label': 'Find a tool or section' });
  const search = h('input', { type: 'search', placeholder: 'Search tools, tabs, or map actions…', 'aria-label': 'Search tools' });
  const results = h('div', { class: 'command-results' });
  const entries = TABS.filter(([key]) => key !== 'admin' || can('admin')).map(([key, name]) => ({ name, run: () => {
    if (key === 'genetics' || key === 'conveyor') { location.href = `/${key}.html`; return; }
    if (tab === 'cams' && key !== 'cams') closeCam(); tab = key; renderTabs(); renderTab();
  } }));
  entries.push({ name: 'Map · Fit full map', run: () => map?.fit() }, { name: 'Map · Measure distance', run: () => $('#bMeasure').click() }, { name: 'Settings · Themes', run: () => $('#settingsBtn').click() });
  const render = () => {
    const matches = entries.filter((entry) => entry.name.toLowerCase().includes(search.value.trim().toLowerCase()));
    results.replaceChildren(...matches.map((entry) => h('button', { onclick: () => { dialog.close(); entry.run(); } }, entry.name)));
    if (!matches.length) results.append(h('p', { class: 'dim' }, 'No matching tools.'));
  };
  search.oninput = render;
  search.onkeydown = (event) => { if (event.key === 'ArrowDown') { event.preventDefault(); results.querySelector('button')?.focus(); } if (event.key === 'Enter') { event.preventDefault(); results.querySelector('button')?.click(); } };
  dialog.append(h('div', { class: 'row' }, h('strong', {}, 'Quick navigation'), h('button', { 'aria-label': 'Close search', onclick: () => dialog.close() }, '×')), search, results);
  dialog.addEventListener('close', () => dialog.remove(), { once: true }); document.body.append(dialog); render(); dialog.showModal(); search.focus();
}
$('#commandSearch').onclick = openCommandSearch;
document.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openCommandSearch(); } });
function renderTabs() {
  $('#workspaceTitle').textContent = TABS.find(([key]) => key === tab)?.[1] ?? 'Dashboard';
  $('#tabs').replaceChildren(...TABS.filter(([k]) => k !== 'admin' || can('admin')).map(([k, name, ic]) => h('button', { class: tab === k ? 'on' : '', 'data-tab': k, title: name, 'aria-label': name, onclick: () => { if (k === 'players') { location.href = '/players.html'; return; } if (k === 'genetics') { location.href = '/genetics.html'; return; } if (k === 'conveyor') { location.href = '/conveyor.html'; return; } if (tab === 'cams' && k !== 'cams') closeCam(); tab = k; renderTabs(); renderTab(); } }, icon(ic), h('span', { class: 'rail-label' }, name))));
  $('#tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // aktiven Tab sichtbar halten
}
const lastRender = {};
let composingForm = false, deferredFormRender = false;
document.addEventListener('compositionstart', event => { if (event.target.closest?.('#tabBody')) composingForm = true; });
document.addEventListener('compositionend', () => { composingForm = false; if (deferredFormRender) { deferredFormRender = false; requestAnimationFrame(() => { if (!$('#app').classList.contains('hidden')) renderTab(); }); } });
function renderTab(why) {
  if (composingForm) { deferredFormRender = true; return; }
  if (why === 'tick') { const n = performance.now(); if (n - (lastRender[tab] || 0) < 700) return; lastRender[tab] = n; }
  const ONLY = { chat: ['snap', 'chat', 'teamProfiles', 'status', 'settings'], console: ['snap', 'settings'], stats: ['snap'], bases: ['snap', 'bases'], conveyor: ['conveyorFilters'], cams: ['snap', 'cameras', 'camInfo', 'camError'], polls: ['snap', 'polls'], clan: ['snap', 'clan', 'clanchat'] };
  if (ONLY[tab] && why && !ONLY[tab].includes(why)) return; // Eingabe/Stream nicht stören
  const body = $('#tabBody'), prevScroll = body.scrollTop;
  const logEl = body.querySelector('.chat-log'), atBottom = logEl ? logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 20 : true;
  if (tab === 'admin') { if (!why) { body.dataset.tab = 'admin'; renderAdmin(body); } return; }
  body.dataset.tab = tab;
  const R = { team: renderTeam, stats: renderTeamStats, devices: renderDevices, bases: renderBases, conveyor: renderConveyor, cams: renderCams, events: renderEvents, track: renderTrack, console: renderConsoleHelper, polls: renderPolls, clan: renderClan, chat: renderChat }[tab];
  const keep = captureFormFocus(body);
  body.replaceChildren(...R().filter(Boolean));
  updateGameClockUI();
  body.scrollTop = prevScroll;
  const log = body.querySelector('.chat-log'); if (log && atBottom) log.scrollTop = log.scrollHeight;
  restoreFormFocus(body, keep);
}

const connectUsersResource = createScopedResource(
  () => api('GET', '/api/team/connect').then(r => r.users || []),
  () => { if (tab === 'team' && !$('#app').classList.contains('hidden')) renderTab(); }
);
const statsWidgetResource = createScopedResource(
  () => api('GET', '/api/team/stats?range=wipe'),
  () => { if (tab === 'team' && !$('#app').classList.contains('hidden')) renderTab('statsWidget'); },
  60000
);
function renderTeamStatsWidget() {
  const scope = JSON.stringify([S.me?.username, S.status?.serverId, S.info?.seed, S.info?.wipeTime, S.team.members.map(m => m.steamId).sort()]);
  const state = statsWidgetResource.get(scope), data = state.value, summary = summarizeTeamStats(data);
  const open = () => { tab = 'stats'; renderTabs(); renderTab(); };
  const detail = state.status === 'error' ? 'Statistics unavailable. Retrying shortly.' : !data ? 'Loading team statistics…' : summary.available
    ? `${summary.covered}/${summary.total} players${summary.covered < summary.total ? ' · partial totals' : ''}${data.status === 'stale' ? ' · cached' : ''}` : data.message || 'No leaderboard entries available.';
  return h('section', { class: 'team-stats-widget', 'aria-label': 'Team stats widget' },
    h('div', { class: 'team-stats-widget-head' }, h('h3', {}, 'Team Stats'), h('span', { class: 'dim' }, 'Since wipe')),
    h('div', { class: 'team-stats-widget-grid' }, ...[['Kills', summary.kills], ['Deaths', summary.deaths], ['K/D', summary.kd]].map(([label, value]) =>
      h('div', {}, h('span', {}, label), h('strong', {}, summary.available ? String(value) : '—')))),
    h('p', { class: 'dim', role: 'status' }, detail),
    summary.available && data.updatedAt ? h('p', { class: 'dim' }, `Collected ${new Date(data.updatedAt).toLocaleTimeString()}`) : null,
    h('button', { onclick: open }, 'Open Team Stats'));
}
function renderTeam() {
  const connectState = connectUsersResource.get(`${S.me?.username}:${S.status?.serverId || ''}`);
  const connectUsers = connectState.value || [];
  const lead = S.team.leader;
  const members = S.team.members.length ? S.team.members.map((m) => {
    const state = !m.isOnline ? [t('offline'), ''] : !m.isAlive ? [t('tot'), 'bad'] : m.afk ? ['AFK', 'warn'] : [t('online'), 'ok'];
    const profile = S.teamProfiles[m.steamId] || {}, displayName = profile.name || m.name;
    const initials = String(displayName || '?').trim().slice(0, 2).toUpperCase();
    const avatar = h('span', { class: 'steam-avatar', title: 'Steam profile' }, profile.avatar
      ? h('img', { src: profile.avatar, alt: displayName+' Steam avatar', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => { e.currentTarget.parentElement.replaceChildren(document.createTextNode(initials)); } })
      : initials);
    return h('div', { class: 'item' }, h('div', { class: 'top' },
      avatar, steamProfileUrl(m.steamId)
        ? h('a', { class: 'name steam-profile-link', href: steamProfileUrl(m.steamId), target: '_blank', rel: 'noopener noreferrer', title: 'Open Steam profile' }, (m.steamId === lead ? '👑 ' : '') + displayName)
        : h('span', { class: 'name', title: m.name }, (m.steamId === lead ? '👑 ' : '') + displayName), h('span', { class: `chip ${state[1]}` }, state[0]), m.isOnline ? h('span', { class: 'chip' }, m.grid) : null,
      m.isOnline && m.isAlive && m.spawnTime > 1e9 && m.spawnTime * 1000 < Date.now() ? h('span', { class: 'chip', title: t('Lebt seit dem letzten Spawn') }, `⏱ ${fmtLeft(Date.now() - m.spawnTime * 1000)}`) : null,
      h('button', { title: t('Auf Karte zeigen / folgen'), disabled: !m.isOnline, onclick: () => { map.follow = map.follow === m.steamId ? null : m.steamId; if (map.follow) map.center(m.x, m.y); renderTab(); } }, map.follow === m.steamId ? t('📍 folge') : '📍')));
  }) : [h('div', { class: 'dim' }, t('Keine Teamdaten.'))];
  return [...members, h('h3', {}, 'Connect apps'), h('div', { class: 'hint' }, 'Linked accounts, not proof that Connect is currently running.'), connectState.status === 'loading' && !connectUsers.length ? h('div', { class: 'dim', role: 'status' }, 'Loading Connect links…') : connectState.status === 'error' ? h('div', { class: 'dim', role: 'status' }, 'Connect links unavailable. Retrying shortly.') : !connectUsers.length ? h('div', { class: 'dim' }, 'No Connect accounts linked yet.') : null, ...connectUsers.map(u => h('div', { class: 'item' }, h('strong', {}, S.teamProfiles[u.steamId]?.name || u.name), h('span', { class: 'chip' }, 'Connect linked'), h('div', { class: 'dim' }, u.lastSync ? `Last profile sync: ${new Date(u.lastSync).toLocaleString()}` : 'No profile sync recorded'))), renderGameClock(), renderTeamStatsWidget()];
}

function renderTrack() {
  const players = S.tracked || [], activity = (S.events || []).filter((event) => event.kind === 'track').slice(0, 20);
  const add = async () => {
    const field = $('#trackSteamId'), steamId = field.value.trim();
    try {
      const result = await api('POST', '/api/tracked', { steamId }); S.tracked = result.players || [];
      toast(`Tracking ${result.player?.name || steamId}.`, 'ok'); renderTab();
    } catch (error) { fail(error); }
  };
  return [
    h('h3', {}, 'Track'), h('a',{href:'/players.html',class:'button'},'Server player list →'),
    h('div', { class: 'dim' }, 'Track up to five Steam players on this Rust server. Join and leave changes appear here and can be sent to Discord and in-game chat.'),
    S.demo ? h('div', { class: 'item row' }, h('span', {}, 'Demo player: Raider'), h('button', { onclick: () => { const field = $('#trackSteamId'); if (field) { field.value = '76561198999999999'; add(); } } }, 'Add demo player')) : null,
    can('member') ? h('div', { class: 'item col' }, h('strong', {}, 'Add a tracked player'), h('div', { class: 'row' }, h('input', { id: 'trackSteamId', class: 'grow', placeholder: 'Steam64 ID', inputmode: 'numeric', maxlength: 17, onkeydown: (event) => event.key === 'Enter' && add() }), h('button', { class: 'primary', onclick: add }, 'Add'))) : null,
    h('h3', {}, 'Tracked players'),
    ...(!players.length ? [h('div', { class: 'item dim' }, 'No players are being tracked yet.')] : players.map((player) => h('div', { class: 'item' },
      h('div', { class: 'top' }, h('span', { class: `chip ${player.online ? 'ok' : ''}` }, player.online ? 'ONLINE' : 'OFFLINE'), h('span', { class: 'name' }, player.name), can('member') ? h('button', { title: 'Stop tracking', onclick: async () => { try { const r = await api('DELETE', `/api/tracked/${encodeURIComponent(player.steamId)}`); S.tracked = r.players || []; renderTab(); } catch (error) { fail(error); } } }, 'Remove') : null),
      h('div', { class: 'track-id' }, player.steamId)))),
    h('h3', {}, 'Recent activity'),
    ...(!activity.length ? [h('div', { class: 'item dim' }, 'No tracked-player activity yet.')] : [h('div', { class: 'item track-feed' }, ...activity.map((event) => {
      const online = /went online|is now online/i.test(event.text);
      return h('div', { class: 'track-feed-row' }, h('span', { class: `track-status ${online ? 'online' : 'offline'}`, 'aria-label': online ? 'Online' : 'Offline' }, online ? '↑' : '↓'), h('span', { class: 'track-message' }, event.text), h('span', { class: 'dim' }, ago(event.ts)));
    }))]),
  ].filter(Boolean);
}

async function copyDashboardText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard.', 'ok'); }
  catch { toast('Clipboard access was denied by the browser.', true); }
}
function saveConsoleKey(id, value) {
  consoleKeys[id] = value;
  try { localStorage.setItem('orp.console.keys', JSON.stringify(consoleKeys)); } catch { /* Local-only setting. */ }
}
function saveConsoleValues(id, value) {
  consoleValues[id] = value;
  try { localStorage.setItem('orp.console.values', JSON.stringify(consoleValues)); } catch { /* Local-only setting. */ }
}
function renderConsoleCommand(command) {
  const craft = !!command.craftAction;
  const values = { ...(consoleValues[command.id] || {}) };
  if (!values.amount) values.amount = 1;
  const outputCode = h('code', {}, '');
  const copyCommand = h('button', { disabled: true, title: 'Copy command', onclick: () => copyDashboardText(outputCode.textContent) }, 'Copy');
  const bindCode = h('code', {}, 'Choose a key');
  const copyBind = h('button', { disabled: true, title: 'Copy key bind', onclick: () => {
    const selectedKey = bindInput.value.trim(); saveConsoleKey(command.id, selectedKey);
    try { copyDashboardText(buildConsoleBind(selectedKey, outputCode.textContent)); } catch (error) { fail(error); }
  } }, 'Copy bind');
  const bindInput = h('input', { class: 'console-key', value: consoleKeys[command.id] || command.key || '', maxlength: 32, 'aria-label': `Key for ${command.title}`, onchange: () => saveConsoleKey(command.id, bindInput.value.trim()) });
  const updateOutput = () => {
    try {
      const generated = buildConsoleCommand(command, values, craftSelection);
      outputCode.textContent = generated; outputCode.title = '';
      copyCommand.disabled = false;
      const key = bindInput.value.trim();
      bindCode.textContent = key ? buildConsoleBind(key, generated) : 'Choose a key';
      bindCode.title = '';
      copyBind.disabled = !key;
    } catch (error) {
      outputCode.textContent = craft ? 'Select an item to build this command.' : `Adjust values: ${error.message}`;
      outputCode.title = error.message; copyCommand.disabled = true; copyBind.disabled = true;
      bindCode.textContent = 'Choose a key'; bindCode.title = error.message;
    }
  };
  const fields = (command.fields || []).map((field) => {
    const value = values[field.id] ?? field.value;
    const control = field.type === 'select'
      ? h('select', { value, 'aria-label': field.label, onchange: (event) => { values[field.id] = event.target.value; saveConsoleValues(command.id, values); updateOutput(); } }, ...field.options.map(([id, label]) => h('option', { value: id, selected: id === value }, label)))
      : h('input', { type: field.type || 'text', value, min: field.min, max: field.max, step: field.step, maxlength: field.maxLength, 'aria-label': field.label, oninput: (event) => { values[field.id] = event.target.value; saveConsoleValues(command.id, values); updateOutput(); } });
    return h('label', { class: 'console-field' }, h('span', {}, field.label), control);
  });
  if (craft) {
    fields.push(h('label', { class: 'console-field' }, h('span', {}, 'Amount'), h('input', { type: 'number', min: 1, max: 1000, value: values.amount, 'aria-label': 'Craft amount', oninput: (event) => { values.amount = event.target.value; saveConsoleValues(command.id, values); updateOutput(); } })));
    fields.unshift(h('label', { class: 'console-field console-item-search' }, h('span', {}, 'Item'), h('div', { class: 'console-search-row' },
      h('input', { type: 'search', value: craftSearch, placeholder: 'Search item…', 'aria-label': 'Search item names', oninput: (event) => {
        craftSearch = event.target.value; craftSelection = null; craftResults = []; updateOutput(); clearTimeout(craftSearchTimer);
        if (craftSearch.trim().length < 2) return;
        craftSearchTimer = setTimeout(async () => {
          try { craftResults = (await api('GET', `/api/items/search?q=${encodeURIComponent(craftSearch.trim())}`)).results || []; }
          catch { craftResults = []; }
          renderTab();
        }, 220);
      } }),
      h('span', { class: 'craft-selected' }, craftSelection ? `${craftSelection.name} · ${craftSelection.id}` : 'Choose item'))));
  }
  const card = h('article', { class: 'console-card' },
    h('div', { class: 'console-card-top' }, h('strong', {}, command.title), h('span', { class: 'dim' }, command.category)),
    h('p', {}, command.description),
    fields.length ? h('div', { class: 'console-fields' }, fields) : null,
    craftResults.length ? h('div', { class: 'craft-results' }, ...craftResults.map((item) => h('button', { type: 'button', onclick: () => { craftSelection = item; craftSearch = item.name; craftResults = []; renderTab(); } }, `${item.name} · ${item.id}`))) : null,
    command.referenceOnly ? h('div', { class: 'console-source-note' }, 'Reference example; confirm availability with Rust’s F1 console `find` command.') : null,
    command.source ? h('a', { class: 'console-source-link', href: command.source, target: '_blank', rel: 'noopener noreferrer' }, 'Rust Wiki reference ↗') : null,
    h('div', { class: 'console-code-row' }, outputCode, copyCommand),
    h('div', { class: 'console-bind-row' }, h('label', {}, 'Key', bindInput), bindCode, copyBind));
  bindInput.addEventListener('input', updateOutput);
  updateOutput();
  return card;
}
function renderConsoleHelper() {
  const list = consoleMode === 'client' ? CONSOLE_CLIENT_COMMANDS : CONSOLE_ADMIN_COMMANDS, query = consoleSearch.trim().toLowerCase();
  const filtered = list.filter((command) => `${command.title} ${command.category} ${command.description} ${command.command || ''} ${command.template || ''}`.toLowerCase().includes(query));
  const useful = filtered.filter((command) => command.mostUseful);
  const remaining = filtered.filter((command) => !command.mostUseful);
  const categories = [...new Set(remaining.map((command) => command.category))];
  const sections = [];
  if (useful.length) sections.push(h('h4', { class: 'console-section-title' }, 'Most useful'), ...useful.map(renderConsoleCommand));
  for (const category of categories) sections.push(h('h4', { class: 'console-section-title' }, category), ...remaining.filter((command) => command.category === category).map(renderConsoleCommand));
  return [
    h('div', { class: 'console-heading' }, h('div', {}, h('h3', {}, 'Console Helper'), h('div', { class: 'dim' }, 'Search, customize, then copy client commands and binds into Rust’s F1 console. OpenRustPlus never executes them.'))),
    h('input', { id: 'consoleSearch', type: 'search', value: consoleSearch, placeholder: 'Search commands…', oninput: (event) => { consoleSearch = event.target.value; renderTab(); } }),
    h('div', { class: 'console-tabs' }, h('button', { class: consoleMode === 'client' ? 'on' : '', onclick: () => { consoleMode = 'client'; renderTab(); } }, 'Client Commands'), h('button', { class: consoleMode === 'admin' ? 'on' : '', onclick: () => { consoleMode = 'admin'; renderTab(); } }, 'Admin Commands')),
    consoleMode === 'admin' ? h('div', { class: 'hint' }, 'Admin commands may require server ownership or permissions. OpenRustPlus only copies commands; it never executes them.') : null,
    ...(!filtered.length ? [h('div', { class: 'item dim' }, 'No commands match your search.')] : sections),
  ].filter(Boolean);
}

function renderGameClock() {
  return h('section', { class: 'item game-clock', 'aria-label': 'Rust server game clock and players' },
    h('div', { class: 'game-clock-top' },
      h('div', { class: 'game-clock-brand' }, h('span', { class: 'game-clock-kanji' }, '東京'), h('span', {}, 'TOKYO CLOCK')),
      h('span', { id: 'gameClockStatus', class: 'game-clock-status' }, 'SYNCING')),
    h('div', { class: 'game-clock-bottom' },
      h('div', { class: 'game-clock-time-pane' },
        h('span', { class: 'game-clock-caption' }, 'RUST · IN-GAME'),
        h('div', { class: 'game-clock-digits' }, h('span', { id: 'gameClockHM' }, '--:--'), h('span', { id: 'gameClockSeconds', class: 'game-clock-seconds' }, '--')),
        h('div', { id: 'gameClockPhase', class: 'game-clock-phase' }, 'Waiting for server time'),
        h('div', { class: 'game-clock-countdowns' },
          h('span', {}, h('b', {}, 'SUNRISE IN'), h('strong', { id: 'gameClockSunrise' }, '—')),
          h('span', {}, h('b', {}, 'SUNSET IN'), h('strong', { id: 'gameClockSunset' }, '—')))),
      h('div', { class: 'game-clock-players' },
        h('span', { class: 'game-clock-people', 'aria-hidden': 'true' }, '♟'),
        h('span', { class: 'game-clock-caption' }, 'PLAYERS'),
        h('strong', { id: 'gameClockPlayers' }, '— / —'),
        h('div', { class: 'game-clock-meter', 'aria-hidden': 'true' }, h('span', { id: 'gameClockMeter' })) )));
}

function updateGameClockUI() {
  const hm = $('#gameClockHM'); if (!hm) return;
  const reading = gameClockState(S.time, S.timeReceivedAt);
  const status = $('#gameClockStatus'), seconds = $('#gameClockSeconds'), phase = $('#gameClockPhase');
  status.classList.toggle('stale', !!reading?.stale);
  status.textContent = reading ? (reading.stale ? 'STALE' : 'LIVE') : 'WAITING';
  hm.textContent = reading?.hm || '--:--'; seconds.textContent = reading?.ss || '--';
  const active = reading && reading.isDay !== null;
  phase.textContent = !reading ? 'Waiting for Rust+ time' : reading.stale ? 'Time sample is out of date' : active ? `${reading.isDay ? 'DAYLIGHT' : 'NIGHT'} · ${reading.isDay ? 'SUNSET' : 'SUNRISE'} ${clock(reading.isDay ? S.time.sunset : S.time.sunrise)}` : 'SERVER TIME';
  const countdown = (seconds) => !reading || reading.stale || !Number.isFinite(seconds) ? '—' : seconds >= 3600
    ? `${Math.floor(seconds / 3600)}h ${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}m`
    : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
  $('#gameClockSunrise').textContent = countdown(reading?.untilSunriseSeconds);
  $('#gameClockSunset').textContent = countdown(reading?.untilSunsetSeconds);
  const players = Number(S.info?.players), max = Number(S.info?.maxPlayers);
  $('#gameClockPlayers').textContent = Number.isFinite(players) && Number.isFinite(max) ? `${players} / ${max}` : '— / —';
  $('#gameClockMeter').style.width = Number.isFinite(players) && max > 0 ? `${Math.min(100, Math.max(0, players / max * 100))}%` : '0%';
  $('#gameClockPlayers').parentElement.classList.toggle('night', !!reading && reading.isDay === false);
}

setInterval(updateGameClockUI, 1000);

function renderDevices() {
  const groups = {}; for (const d of S.devices) (groups[d.group || ''] ||= []).push(d);
  const out = [];
  for (const [g, list] of Object.entries(groups).sort()) {
    if (g) out.push(h('h3', {}, g, can('member') ? h('button', { style: 'margin-left:8px;padding:1px 6px', onclick: () => groupSet(list, true) }, t('alle an')) : null, can('member') ? h('button', { style: 'margin-left:4px;padding:1px 6px', onclick: () => groupSet(list, false) }, t('alle aus')) : null));
    for (const d of list) out.push(deviceCard(d));
  }
  if (!S.devices.length) out.push(h('div', { class: 'dim' }, t('Noch keine Geräte. Im Spiel ein Smart-Gerät mit der Rust+-App koppeln (der Bot-Account muss verbunden sein) oder unten manuell per Entity-ID hinzufügen.')));
  if (can('member')) out.push(h('details', {}, h('summary', {}, t('Gerät manuell hinzufügen')), h('div', { class: 'col', style: 'margin-top:6px' },
    h('input', { id: 'nd-id', placeholder: 'Entity-ID', inputmode: 'numeric' }), h('input', { id: 'nd-name', placeholder: 'Name' }),
    h('select', { id: 'nd-type' }, h('option', { value: 'switch' }, 'Smart Switch'), h('option', { value: 'alarm' }, 'Smart Alarm'), h('option', { value: 'storage' }, 'Storage Monitor')),
    h('button', { onclick: () => api('POST', '/api/devices', { entityId: $('#nd-id').value, name: $('#nd-name').value, type: $('#nd-type').value }).catch(fail) }, t('Hinzufügen')))));
  return out;
}
const groupSet = (list, v) => list.filter((d) => d.type === 'switch' && !d.pending && d.online !== false && S.status.state === 'connected').forEach((d) => api('POST', `/api/devices/${d.entityId}/set`, { value: v }).catch(fail));
function deviceCard(d) {
  const top = h('div', { class: 'top' }, h('span', { class: 'name', title: d.name }, d.name), d.online === false ? h('span', { class: 'chip bad' }, 'offline') : null);
  if (d.type === 'switch') top.append(h('button', { class: `sw ${d.value ? 'on' : ''}`, disabled: !can('member') || d.online === false || d.pending || S.status.state !== 'connected', 'aria-busy': String(!!d.pending), title: d.pending ? 'Waiting for server confirmation…' : d.value ? t('Ausschalten') : t('Einschalten'), onclick: () => api('POST', `/api/devices/${d.entityId}/set`, { value: !d.value }).catch(fail) }));
  if (d.type === 'alarm') top.append(h('span', { class: `chip ${d.value ? 'bad' : 'ok'}` }, d.value ? t('ausgelöst') : t('ruhig')));
  const info = [];
  if (d.type === 'storage') info.push(h('div', { class: 'dim' }, d.upkeepUntil ? t('Upkeep noch {t}', { t: fmtLeft(d.upkeepUntil - Date.now()) }) : t('Kein Upkeep'), ` · ${t('{n} Items', { n: d.items ?? 0 })}`));
  const meta = h('div', { class: 'dim' }, [d.cmd || '', d.chat === false ? '🚫 Chat' : '', d.x != null ? '📍' : ''].filter(Boolean).join(' · '));
  const err = d.online === false ? h('div', { class: 'err', style: 'min-height:0;font-size:12px' }, t('Nicht erreichbar{err}. Meist ist das Bot-Konto am Gerät nicht autorisiert oder das Gerät wurde zerstört.', { err: d.error ? ` (${d.error})` : '' })) : null;
  const card = h('div', { class: 'item' }, top, ...info, err, meta);
  if (can('member')) card.append(h('details', {}, h('summary', {}, t('Bearbeiten')), editForm(d)));
  return card;
}
function editForm(d) {
  const f = {}; const inp = (k, ph, v) => (f[k] = h('input', { placeholder: ph, value: v ?? '' }));
  const chat = h('input', { type: 'checkbox', checked: d.chat !== false });
  return h('div', { class: 'col', style: 'margin-top:6px' }, inp('name', 'Name', d.name), inp('group', t('Gruppe (z.B. Basis)'), d.group), inp('cmd', t('Chat-Name (z.B. tor)'), d.cmd),
    h('label', { class: 'chk' }, chat, t('Per Chat-Command steuerbar')),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => api('PATCH', `/api/devices/${d.entityId}`, { name: f.name.value, group: f.group.value, cmd: f.cmd.value, chat: chat.checked }).catch(fail) }, t('Speichern')),
      h('button', { title: t('Prüft, ob das Bot-Konto das Gerät erreicht'), onclick: () => api('POST', `/api/devices/${d.entityId}/check`).then((r) => toast(r.ok ? t('Gerät erreichbar – Konto ist berechtigt') : t('Nicht erreichbar: {err}', { err: r.error }), !r.ok)).catch(fail) }, t('✔ Prüfen')),
      h('button', { onclick: () => { setMode({ place: d.entityId }); } }, t('📍 Auf Karte setzen')),
      d.x != null ? h('button', { onclick: () => api('PATCH', `/api/devices/${d.entityId}`, { x: null, y: null }).catch(fail) }, '✕') : null,
      can('admin') ? h('button', { onclick: () => confirm(t('Gerät entfernen?')) && api('DELETE', `/api/devices/${d.entityId}`).catch(fail) }, '🗑') : null));
}


// ---------- Shops ----------
// ---------- Industrial Conveyor filter library ----------
const CONVEYOR_CONTAINERS = [
  ['small-box', 'Small Wooden Box', 18], ['large-box', 'Large Wooden Box', 48], ['tool-cupboard', 'Tool Cupboard', 24],
  ['locker', 'Locker', 42], ['fridge', 'Fridge', 36], ['vending-machine', 'Vending Machine', 30],
  ['furnace', 'Furnace', 6], ['large-furnace', 'Large Furnace', 18], ['electric-furnace', 'Electric Furnace', 6],
  ['oil-refinery', 'Small Oil Refinery', 6], ['drop-box', 'Drop Box', 1], ['custom', 'Custom container', 48],
];
const CONVEYOR_CATEGORIES = ['Weapons', 'Construction', 'Items', 'Resources', 'Clothing', 'Tools', 'Medical', 'Food', 'Ammo', 'Traps', 'Other', 'Components', 'Electrical', 'Fun'];
function loadConveyorFilters() {
  if (conveyorLoaded || conveyorLoadPromise) return;
  conveyorLoadPromise = api('GET', '/api/conveyor-filters').then((result) => {
    conveyorFilters = Array.isArray(result.filters) ? result.filters : []; conveyorLoadError = '';
  }).catch((error) => { conveyorLoadError = error.message; }).finally(() => {
    conveyorLoaded = true; conveyorLoadPromise = null;
    if (tab === 'conveyor') renderTab();
  });
}
function beginConveyorDraft(filter = null) {
  conveyorDraft = filter ? structuredClone(filter) : {
    name: '', container: 'large-box', slots: 48, collection: '', description: '', categories: [], perfectSmelting: false, rules: [],
  };
  renderTab();
}
async function saveConveyorDraft() {
  const draft = conveyorDraft;
  if (!draft) return;
  const body = {
    name: draft.name, container: draft.container, slots: Number(draft.slots), collection: draft.collection,
    description: draft.description, categories: draft.categories || [], perfectSmelting: !!draft.perfectSmelting,
    rules: draft.rules.map(({ itemId, mode, amount, keepLit }) => ({ itemId, mode, amount: Number(amount), keepLit: Number(keepLit || 0) })),
  };
  try {
    const result = draft.id
      ? await api('PUT', `/api/conveyor-filters/${encodeURIComponent(draft.id)}`, body)
      : await api('POST', '/api/conveyor-filters', body);
    const index = conveyorFilters.findIndex((filter) => filter.id === result.filter.id);
    if (index < 0) conveyorFilters.unshift(result.filter); else conveyorFilters[index] = result.filter;
    conveyorDraft = null; toast('Conveyor filter saved for the team.', 'ok'); renderTab();
  } catch (error) { fail(error); }
}
function conveyorExport(filter) {
  const { id, createdBy, createdAt, updatedAt, uses, ...config } = filter;
  return JSON.stringify({ format: 'openrustplus-conveyor-filter', version: 1, ...config }, null, 2);
}
async function recordConveyorUse(filter) {
  try { const result = await api('POST', `/api/conveyor-filters/${encodeURIComponent(filter.id)}/use`); filter.uses = result.uses; }
  catch (error) { fail(error); }
}
function downloadConveyorFilter(filter) {
  const safeName = String(filter.name || 'conveyor-filter').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'conveyor-filter';
  const url = URL.createObjectURL(new Blob([conveyorExport(filter)], { type: 'application/json' }));
  const link = h('a', { href: url, download: `${safeName}.json` }); document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function importConveyorFilterFile(event) {
  const input = event.currentTarget, file = input.files?.[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (imported?.format !== 'openrustplus-conveyor-filter' || imported.version !== 1 || !Array.isArray(imported.rules)) throw new Error('Choose an OpenRustPlus conveyor JSON export.');
    for (const key of ['format', 'version', 'id', 'createdBy', 'createdAt', 'updatedAt', 'uses']) delete imported[key];
    beginConveyorDraft(imported);
  } catch (error) { fail(error); }
  finally { input.value = ''; }
}
function renderConveyor() { location.replace('/conveyor.html'); }

function conveyorRuleHint(mode) {
  return mode === 'BUFFER' ? 'Transfer this batch when the output has at least this amount.'
    : mode === 'MIN' ? 'Only transfer if the input container has at least this amount.'
      : 'Maximum amount in the output container; 0 means unlimited.';
}

// ---------- Kameras ----------
let camState = null, lastCamUrl = null;
function renderCams() {
  const list = S.cameras.map((c) => h('div', { class: 'item' }, h('div', { class: 'top' }, h('span', { class: 'name' }, c.name), h('span', { class: 'chip' }, c.id),
    h('button', { class: camState?.id === c.id ? 'primary' : '', onclick: () => openCam(c.id) }, camState?.id === c.id ? '● live' : '▶'),
    h('button', { onclick: () => confirm(t('Kamera aus der Liste entfernen?')) && api('DELETE', `/api/cameras/${encodeURIComponent(c.id)}`).catch(fail) }, '🗑'))));
  const viewer = h('div', { id: 'camBox', class: 'col' }, h('img', { id: 'camImg', alt: '', style: 'width:100%;background:#000;image-rendering:pixelated;border-radius:8px;min-height:90px' }), h('div', { id: 'camCtl', class: 'col' }), h('div', { class: 'dim', id: 'camMsg' }));
  const out = [viewer, ...(list.length ? list : [h('div', { class: 'dim' }, t('Noch keine Kameras. Trage die Kamera-ID ein, wie sie im Spiel an der Computer-Station steht (z. B. DOME1, OILRIG1 oder dein eigener CCTV-Name).'))]),
    h('details', {}, h('summary', {}, t('Kamera hinzufügen')), h('div', { class: 'col', style: 'margin-top:6px' }, h('input', { id: 'cam-id', placeholder: t('Kamera-ID (z. B. MEINEBASIS1)') }), h('input', { id: 'cam-name', placeholder: t('Anzeigename') }),
      h('button', { onclick: () => api('POST', '/api/cameras', { id: $('#cam-id').value, name: $('#cam-name').value }).catch(fail) }, t('Hinzufügen')))),
    h('div', { class: 'dim' }, t('Der Rust-Server erlaubt nur eine Kamera gleichzeitig. Das Bild wird auf dem Server gerendert (nutzt etwas CPU).'))];
  setTimeout(updateCamUI, 0);
  return out;
}
function openCam(id) { if (!can('member')) return toast(t('Kameras: mindestens Rolle „member“'), true); camState = null; ws.send(JSON.stringify({ t: 'camOpen', id })); $('#camMsg') && ($('#camMsg').textContent = t('Verbinde mit Kamera…')); }
function closeCam() { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'camClose' })); camState = null; }
function camFrame(blob) {
  const img = $('#camImg'); if (!img) return;
  const url = URL.createObjectURL(blob); img.src = url; if (lastCamUrl) URL.revokeObjectURL(lastCamUrl); lastCamUrl = url;
}
function updateCamUI() {
  const ctl = $('#camCtl'), msg = $('#camMsg'); if (!ctl) return;
  ctl.replaceChildren();
  if (!camState) { if (msg && !msg.textContent.startsWith(t('Verbinde'))) msg.textContent = ''; $('#camImg')?.removeAttribute('src'); return; }
  const f = camState.info.flags, ptz = !!(f & 2), turret = !!(f & 32);
  if (msg) msg.textContent = `${camState.id} · ${camState.info.width}×${camState.info.height} · ${ptz ? t('schwenkbar') : t('fest')}${turret ? ' · Auto-Turret' : ''}`;
  const send = (m) => ws.send(JSON.stringify({ t: 'camInput', buttons: 0, x: 0, y: 0, ...m }));
  const hold = (label, x, y) => { let timer; const stop = () => { clearInterval(timer); timer = null; }; return h('button', { style: 'font-size:18px', onpointerdown: (e) => { e.preventDefault(); send({ x, y }); timer = setInterval(() => send({ x, y }), 130); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop }, label); };
  if (ptz) ctl.append(h('div', { class: 'row', style: 'justify-content:center' }, hold('◀', -1, 0), hold('▲', 0, 1), hold('▼', 0, -1), hold('▶', 1, 0)));
  const act = (kind, label) => h('button', { onclick: () => ws.send(JSON.stringify({ t: 'camAction', kind })) }, label);
  ctl.append(h('div', { class: 'row' }, ptz ? act('zoom', '🔍 Zoom') : null, turret ? act('shoot', t('🔫 Schießen')) : null, turret ? act('reload', t('↻ Nachladen')) : null, h('button', { onclick: () => { closeCam(); } }, t('✕ Schließen'))));
}

function renderEvents() {
  const out = [h('h3', {}, t('Ereignisse'))];
  if(can('admin'))out.push(h('button',{onclick:async()=>{try{const ticket=await api('POST','/api/audio/link-code',{});const area=h('div',{class:'hint'},'Open Connect, review the local-output consent and start detection yourself. Nothing is captured automatically.',h('button',{class:'primary',onclick:()=>{location.href=`openrustplus://sound?app=${encodeURIComponent(location.origin)}&code=${encodeURIComponent(ticket.code)}`;}},'Open sound monitor'));const dialog=h('dialog',{style:'max-width:500px;background:var(--panel,#24282e);color:inherit;border:1px solid #58616c;border-radius:10px'},h('h3',{},'Connect sound events · Beta'),area,h('button',{onclick:()=>dialog.close()},'Close'));document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();}catch(error){fail(error);}}},'Link Connect sound events · Beta'));
  out.push(...(S.events.length ? S.events.slice(0, 40).map((e) => h('div', { class: 'item' }, h('div', {}, e.text), h('div', { class: 'dim' }, ago(e.ts)))) : [h('div', { class: 'dim' }, t('Noch nichts passiert.'))]));
  out.push(h('h3', {}, t('Letzte Tode')));
  out.push(...(S.deaths.length ? S.deaths.slice(0, 15).map((d) => h('div', { class: 'item' }, h('div', { class: 'top' }, h('span', { class: 'name' }, `☠️ ${d.name}`), h('span', { class: 'chip' }, d.grid), h('button', { onclick: () => map.center(d.x, d.y) }, '📍')), h('div', { class: 'dim' }, ago(d.ts)))) : [h('div', { class: 'dim' }, t('Keine Tode aufgezeichnet.'))]));
  return out;
}

// ---------- Rundgang (Tipps & Tricks) ----------
const TOUR = [
  { sel: '#mapWrap', title: t('Live-Karte'), text: t('Mausrad oder zwei Finger zoomen, Ziehen verschiebt die Karte. Fahre über ein Symbol für Details. Rechtsklick auf eine Notiz löscht sie.') },
  { sel: '#mapBar', title: t('Werkzeuge'), text: t('Blende Ebenen ein und aus, zeige die Heatmap (Aufenthalt, Tode, Events) oder setze Notizen auf die Karte.') },
  { tab: 'team', sel: '#tabBody', title: 'Team', text: t('Mit 📍 folgt die Karte einem Spieler. Ziehen auf der Karte beendet das Folgen. Der Zeit-Chip zeigt, wie lange jemand lebt.') },
  { tab: 'devices', sel: '#tabBody', title: t('Geräte'), text: t('Schalte Smart Switches per Klick. Unter „Bearbeiten“ vergibst du einen Chat-Namen, dann funktioniert im Spielchat z. B. „!on tor“.') },
  { tab: 'polls', sel: '#tabBody', title: t('Umfragen'), text: t('Starte hier eine Umfrage oder im Chat mit „!poll Raid heute? | Ja | Nein“. Abstimmen mit „!vote 1“. Ohne Antworten gibt es Ja/Nein, Standard sind 120 Sekunden.') },
  { tab: 'clan', sel: '#tabBody', title: 'Clan', text: t('Mitglieder, MOTD und Clan-Chat auf einen Blick. Das Bot-Konto muss dafür im Spiel im Clan sein.') },
  { tab: 'chat', sel: '#tabBody', title: t('Chat-Bot'), text: t('Mit „!help“ im Spielchat siehst du alle Commands. Das Prefix änderst du im Admin-Bereich.') },
  { tab: 'admin', admin: true, sel: '#tabBody', title: 'Admin', text: t('Hier koppelst du Server, legst Benutzer an und wählst, welche Ereignisse in Teamchat oder Discord gemeldet werden.') },
];
let tourI = -1, tourFrom = 'team', tourDone = false;
const tourSteps = () => TOUR.filter((s) => !s.admin || can('admin'));
function tourAuto() {
  if (tourDone) return; tourDone = true;
  let seen = false; try { seen = localStorage.getItem('orp.tour') === '1'; } catch { /* egal */ }
  if (!seen) setTimeout(() => tourShow(0), 800);
}
function tourShow(i) {
  const steps = tourSteps();
  if (i < 0) return;
  if (i >= steps.length) return tourEnd();
  if (tourI < 0) tourFrom = tab;
  tourI = i; const s = steps[i];
  if (s.tab && tab !== s.tab) { if (tab === 'cams') closeCam(); tab = s.tab; renderTabs(); renderTab(); }
  const r = $(s.sel)?.getBoundingClientRect(), hole = $('#tourHole').style;
  if (r && r.width) Object.assign(hole, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
  else Object.assign(hole, { left: '50%', top: '50%', width: '0px', height: '0px' });
  $('#tourCard').replaceChildren(h('div', { class: 'dim' }, t('Tipp {i} von {n}', { i: i + 1, n: steps.length })), h('h3', {}, s.title), h('div', {}, s.text),
    h('div', { class: 'row' }, h('button', { onclick: tourEnd }, t('Überspringen')),
      h('span', {}, i > 0 ? h('button', { onclick: () => tourShow(i - 1) }, t('Zurück')) : null, ' ', h('button', { class: 'primary', onclick: () => tourShow(i + 1) }, i === steps.length - 1 ? t('Fertig') : t('Weiter')))));
  $('#tour').classList.remove('hidden');
}
function tourEnd() {
  tourI = -1; $('#tour').classList.add('hidden');
  try { localStorage.setItem('orp.tour', '1'); } catch { /* egal */ }
  if (tab !== tourFrom) { tab = tourFrom; renderTabs(); renderTab(); }
}
$('#tourBtn').onclick = () => { $('#settingsPanel').classList.add('hidden'); $('#settingsBtn').setAttribute('aria-expanded', 'false'); tourShow(0); };
window.addEventListener('resize', () => { if (tourI >= 0) tourShow(tourI); });
window.addEventListener('keydown', (e) => {
  if (tourI < 0) return;
  if (e.key === 'Escape') tourEnd(); else if (e.key === 'ArrowRight') tourShow(tourI + 1); else if (e.key === 'ArrowLeft') tourShow(tourI - 1);
});

// ---------- Umfragen ----------
const pollLeft = (a) => `${Math.max(0, Math.ceil((a.endsAt - Date.now()) / 1000))} s`;
setInterval(() => { const e = $('#pollLeft'); if (e && S.polls.active) e.textContent = pollLeft(S.polls.active); }, 1000);
function renderPolls() {
  const { active: a, history } = S.polls, me = `web:${S.me.username}`, out = [];
  if (a) {
    const total = a.options.reduce((n, o) => n + o.votes, 0);
    out.push(h('div', { class: 'item' },
      h('div', { class: 'top' }, h('span', { class: 'name', title: a.question }, a.question), h('span', { class: 'chip warn', id: 'pollLeft' }, pollLeft(a))),
      ...a.options.map((o, i) => h('button', { class: `opt ${a.votes[me] === i ? 'mine' : ''}`, disabled: !can('member'), title: o.voters.join(', '),
        onclick: () => api('POST', '/api/polls/vote', { option: i }).catch(fail) },
        h('span', { class: 'fill', style: `width:${total ? Math.round((o.votes / total) * 100) : 0}%` }), h('span', { class: 'lbl' }, o.text), h('b', {}, o.votes))),
      h('div', { class: 'dim' }, t(total === 1 ? 'von {by} · {n} Stimme · im Spielchat: {p}vote <Nr>' : 'von {by} · {n} Stimmen · im Spielchat: {p}vote <Nr>', { by: a.by, n: total, p: S.settings.prefix || '!' })),
      can('member') ? h('button', { onclick: () => api('DELETE', '/api/polls/active').catch(fail) }, t('Jetzt beenden')) : null));
  } else {
    out.push(h('div', { class: 'dim' }, t('Keine Umfrage aktiv.')));
    if (can('member')) {
      const start = () => api('POST', '/api/polls', { question: $('#pq').value, options: $('#po').value.split('\n'), seconds: Number($('#ps').value) }).catch(fail);
      out.push(h('div', { class: 'item col' }, h('input', { id: 'pq', placeholder: t('Frage, z. B. Raid heute?'), maxlength: 80 }),
        h('textarea', { id: 'po', rows: 3, placeholder: t('Antworten, eine pro Zeile (leer = Ja / Nein)') }),
        h('div', { class: 'row' }, h('select', { id: 'ps' }, [60, 120, 300, 600].map((s) => h('option', { value: s, selected: s === 120 }, t('{n} Sek.', { n: s })))), h('button', { class: 'primary', onclick: start }, t('Umfrage starten')))));
    }
  }
  if (history.length) out.push(h('h3', {}, t('Letzte Umfragen')), ...history.slice(0, 5).map((p) => h('div', { class: 'item' }, h('div', { class: 'name', title: p.question }, p.question),
    h('div', { class: 'dim' }, p.options.map((o) => `${o.text} ${o.votes}`).join(' · '), ` · ${ago(p.endedAt)}`))));
  return out;
}

// ---------- Clan ----------
function renderClan() {
  const c = S.clan;
  if (!c) return [h('div', { class: 'dim' }, t('Kein Clan gefunden. Das Bot-Konto muss im Spiel in einem Clan sein.'))];
  const nm = (id, name) => name || t('Spieler …{id}', { id: id.slice(-5) });
  const send = () => { const el = $('#clanIn'); const text = el.value.trim(); if (!text) return; el.value = ''; api('POST', '/api/clan/chat', { text }).catch(fail); };
  return [
    h('div', { class: 'item' }, h('div', { class: 'top' }, h('span', { class: 'name' }, c.name), h('span', { class: 'chip' }, t('{n} Mitglieder', { n: `${c.members.length}${c.max ? `/${c.max}` : ''}` })), h('span', { class: 'chip ok' }, t('{n} online', { n: c.members.filter((m) => m.online).length }))),
      c.motd ? h('div', {}, `📌 ${c.motd}`) : null),
    ...c.members.map((m) => h('div', { class: 'item' }, h('div', { class: 'top' }, h('span', { class: 'name' }, nm(m.steamId, m.name)), m.role ? h('span', { class: 'chip' }, m.role) : null,
      h('span', { class: `chip ${m.online ? 'ok' : ''}` }, m.online ? 'online' : m.lastSeen ? ago(m.lastSeen) : 'offline')))),
    h('h3', {}, 'Clan-Chat'),
    h('div', { class: 'chat-log' }, S.clanChat.map((m) => h('div', { class: 'msg' }, h('b', {}, `${m.name}: `), m.message))),
    can('member') ? h('div', { class: 'row' }, h('input', { id: 'clanIn', style: 'flex:1', placeholder: t('Nachricht an den Clan…'), maxlength: 100, onkeydown: (e) => e.key === 'Enter' && send() }), h('button', { class: 'primary', onclick: send }, t('Senden'))) : null,
  ];
}

function chatDisplayName(m) {
  const id = String(m.steamId || '');
  return S.teamProfiles[id]?.name || S.team.members.find(p => String(p.steamId) === id)?.name || (m.name && !/^7656119\d{10}$/.test(m.name) ? m.name : 'Steam player');
}
function renderChat() {
  const log = h('div', { class: 'chat-log' }, S.chat.map((m) => h('div', { class: `msg ${m.message.startsWith(S.settings.botTag || '\u0000') ? 'bot' : ''}` }, h('b', {}, chatDisplayName(m) + ': '), m.message)));
  const send = () => { const el = $('#chatIn'); const text = el.value.trim(); if (!text) return; el.value = ''; api('POST', '/api/chat', { text }).catch(fail); };
  return [h('h3', {}, 'Team chat'), h('div', { class: 'hint' }, 'Global server chat is not exposed by Rust+. This channel sends to your in-game team.'), log, h('div', { class: 'dim' }, t('Command-Prefix: {p} · !help im Spielchat', { p: S.settings.prefix || '!' })),
    can('member') ? h('div', { class: 'row' }, h('input', { id: 'chatIn', style: 'flex:1', placeholder: t('Nachricht an Teamchat…'), maxlength: 200, onkeydown: (e) => e.key === 'Enter' && send() }), h('button', { class: 'primary', onclick: send }, t('Senden'))) : null];
}

// ---------- Admin ----------
let importWatch = 0;
function watchImport(ticket, fields) {
  const generation = ++importWatch;
  const clearCode = () => { fields.importCode.value = ''; for (const key of ['importCode','copyCodeBtn','revokeCodeBtn']) fields[key].classList.add('hidden'); };
  const poll = async () => {
    if (generation !== importWatch || !fields.importExpiry.isConnected || fields.importCode.value !== ticket.code || S.me?.role !== 'admin') return;
    let status;
    try {
      const response = await fetch('/api/accounts/import-code/' + encodeURIComponent(ticket.id) + '/status', {cache:'no-store'});
      if (response.status === 401 || response.status === 403) return;
      if (response.status === 404) { clearCode(); fields.importExpiry.textContent = 'Import status is no longer available. Create a new code if needed.'; return; }
      if (response.ok) status = await response.json();
    } catch { /* A temporary outage can be retried until the code expires. */ }
    if (generation !== importWatch || !fields.importExpiry.isConnected || fields.importCode.value !== ticket.code) return;
    const messages = {completed:'Configuration imported. Pair a Rust server to finish setup.',failed:'Import failed. Create a new code and retry in Connect.',revoked:'Code revoked.',expired:'Code expired. Create a new one-time code.'};
    if (messages[status?.state]) { clearCode(); fields.importExpiry.textContent = messages[status.state]; return; }
    if (Date.now() >= ticket.expiresAt + 5000) { clearCode(); fields.importExpiry.textContent = messages.expired; return; }
    if (status?.state === 'importing') fields.importExpiry.textContent = 'Importing configuration…';
    setTimeout(poll, 3000);
  };
  setTimeout(poll, 1000);
}
async function renderAdmin(body) {
  let cfg, cmds, users, audit, pair;
  try { [cfg, cmds, users, audit, pair] = await Promise.all(['/api/settings', '/api/commands', '/api/users', '/api/audit', '/api/accounts'].map((u) => api('GET', u))); } catch (e) { return fail(e); }
  const A = cfg.announce, el = {};
  const chatMasterText = cfg.chatMasterStatus?.mode === 'standalone'
    ? t('Single-instance mode: this instance handles game commands and alerts.')
    : cfg.chatMasterStatus?.isMaster
      ? t('This instance is the active chat master.')
      : cfg.chatMasterStatus?.state === 'standby'
        ? t('Another connected instance handles game commands and alerts.')
        : t('Redis coordination is unavailable; command handling is paused on this instance.');
  const gateway = cfg.discordGatewayStatus || {};
  const discordGatewayText = gateway.state === 'connected' ? 'Discord bot is connected and listening for channel commands.'
    : gateway.state === 'error' ? `Discord bot connection issue: ${gateway.error || 'check bot token and Message Content intent.'}`
      : cfg.discordBotTokenSet ? 'Discord bot is connecting…' : 'No Discord bot is configured. A webhook can post alerts but cannot receive commands.';
  const chk = (key, label) => h('label', { class: 'chk' }, el[key] = h('input', { type: 'checkbox', checked: cfg[key] }), label);
  const num = (key, label, min, max) => h('label', { class: 'col' }, label, el[key] = h('input', { type: 'number', min, max, value: cfg[key] }));
  const EV = { cargo: t('Cargo Ship'), heli: t('Patrol Heli'), ch47: t('Chinook'), crate: t('Gesperrte Kiste'), explosion: t('Explosion'), death: t('Tod im Team'), online: t('Online/Offline'), alarm: t('Smart Alarm'), timer: t('Timer'), poll: t('Umfragen'), nightfall: 'Nightfall countdown', daynight: t('Tag/Nacht-Wechsel'), track: t('Tracked player join/leave') };
  const discordBotIds = {};
  const discordBotRoleInputs = {};
  const discordBotCommands = ['rust_status', 'rust_events', 'rust_devices', 'rust_chat', 'rust_switch'];
  const discordBotRoleRows = discordBotCommands.map((name) => h('label', { class: 'col' }, `${name} role IDs (comma separated; writes default to Manage Server)`, discordBotRoleInputs[name] = h('input', { value: (cfg.discordCommandRoles?.[name] || []).join(', '), placeholder: '123456789012345678' })));
  const saveDiscordBot = async (register = false) => {
    const commandRoles = Object.fromEntries(discordBotCommands.map((name) => [name, discordBotRoleInputs[name].value.split(',').map((x) => x.trim()).filter(Boolean)]));
    try {
      await api('PUT', '/api/settings/discord-bot', { applicationId: discordBotIds.applicationId.value.trim(), publicKey: discordBotIds.publicKey.value.trim(), guildId: discordBotIds.guildId.value.trim(), alertChannelId: discordBotIds.alertChannelId.value.trim(), botToken: discordBotIds.botToken.value.trim(), commandRoles });
      discordBotIds.botToken.value = '';
      if (register) { const r = await api('POST', '/api/settings/discord-bot/register', {}); toast(`Saved and registered ${r.count} Discord commands.`, 'ok'); }
      else toast('Discord bot settings saved.', 'ok');
      renderAdmin(body);
    } catch (e) { fail(e); }
  };
  const evRows = Object.entries(EV).map(([k, n]) => h('tr', {}, h('td', {}, n), h('td', {}, el['a-c-' + k] = h('input', { type: 'checkbox', checked: A[k]?.chat })), h('td', {}, el['a-d-' + k] = h('input', { type: 'checkbox', checked: A[k]?.discord }))));
  const cmdRows = cmds.map((c) => h('label', { class: 'chk', title: t(c.help) }, el['c-' + c.name] = h('input', { type: 'checkbox', checked: !cfg.disabledCommands.includes(c.name) }), `${cfg.prefix}${c.name}`, h('span', { class: 'dim' }, t(c.help))));
  const save = async () => {
    const body = { prefix: el.prefix.value, botTag: el.botTag.value, commandsEnabled: el.commandsEnabled.checked, switchCommandsLeaderOnly: el.switchCommandsLeaderOnly.checked, autoSwitchOnPair: el.autoSwitchOnPair.checked,
    rustmapsAuto: el.rustmapsAuto.checked, rustmapsApiKey: el.rk.value.trim(), pollIntervalMs: Number(el.pollIntervalMs.value), afkMinutes: Number(el.afkMinutes.value), 
      disabledCommands: cmds.filter((c) => !el['c-' + c.name].checked).map((c) => c.name), announce: Object.fromEntries(Object.keys(EV).map((k) => [k, { chat: el['a-c-' + k].checked, discord: el['a-d-' + k].checked }])) };
    try { await api('PUT', '/api/settings', body); toast(t('Gespeichert'), 'ok'); return true; } catch (e) { fail(e); return false; }
  };
  const nu = {}; 
  body.replaceChildren(
    h('h3', {}, t('Chat-Bot')),
    h('h4', {}, t('Chat Master')),
    h('div', { class: 'dim', role: 'status' }, chatMasterText),
    h('div', { class: 'dim' }, t('For multiple instances, set the same REDIS_URL and CHAT_CLUSTER_ID on each instance. Redis elects one connected master and releases the lease on shutdown.')),
    h('label', { class: 'col' }, t('Command-Prefix (Standard: !)'), el.prefix = h('input', { value: cfg.prefix, maxlength: 3 })),
    h('label', { class: 'col' }, t('Antwort-Kennzeichnung'), el.botTag = h('input', { value: cfg.botTag })),
    chk('commandsEnabled', t('Commands aktiv')), chk('switchCommandsLeaderOnly', t('Schalten per Chat nur für Teamleader')),
    h('details', {}, h('summary', {}, t('Einzelne Commands')), h('div', { class: 'col', style: 'margin-top:6px' }, cmdRows)),
    h('h3', {}, t('Benachrichtigungen')),
    h('table', {}, h('tr', {}, h('th', {}, t('Ereignis')), h('th', {}, 'Chat'), h('th', {}, 'Discord')), evRows),
    h('h4', {}, t('Discord-Webhook')),
    h('div', { class: `dim ${cfg.discordStatus?.state === 'error' ? 'err' : ''}`, role: 'status' }, !cfg.discordWebhookSet ? t('Webhook nicht eingerichtet') : cfg.discordStatus?.state === 'error' ? t('Letzter Discord-Versand fehlgeschlagen') : cfg.discordStatus?.state === 'ok' ? t('Letzter Discord-Versand erfolgreich') : t('Webhook eingerichtet')),
    h('label', { class: 'col' }, t('Discord-Webhook-URL'), el.discordWebhook = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'https://discord.com/api/webhooks/…' })),
    h('div', { class: 'row' },
      h('button', { onclick: async () => { const url = el.discordWebhook.value.trim(); if (!url) return toast(t('Webhook-URL eingeben'), true); try { await api('PUT', '/api/settings', { discordWebhook: url }); el.discordWebhook.value = ''; toast(t('Webhook gespeichert'), 'ok'); renderAdmin(body); } catch (e) { fail(e); } } }, t('Webhook speichern')),
      h('button', { onclick: () => api('POST', '/api/settings/discord/test').then(() => toast(t('Discord-Test erfolgreich'), 'ok')).catch(fail), disabled: !cfg.discordWebhookSet }, t('Webhook testen')),
      cfg.discordWebhookSet ? h('button', { onclick: () => confirm(t('Webhook wirklich entfernen?')) && api('DELETE', '/api/settings/discord').then(() => { toast(t('Webhook entfernt'), 'ok'); renderAdmin(body); }).catch(fail) }, t('Webhook entfernen')) : null),
    h('h4', {}, 'Discord Bot'),
    h('div', { class: `dim ${gateway.state === 'error' ? 'err' : ''}`, role: 'status' }, discordGatewayText),
    h('div', { class: 'dim' }, cfg.discordBotTokenSet ? 'Bot token is stored securely and is never shown here.' : 'Create a Discord application and save its bot token below. The outgoing webhook cannot receive commands.'),
    h('label', { class: 'col' }, 'Bot token', discordBotIds.botToken = h('input', { type: 'password', autocomplete: 'new-password', placeholder: cfg.discordBotTokenSet ? 'Stored (leave blank to keep)' : 'Discord bot token' })),
    h('label', { class: 'col' }, 'Application ID', discordBotIds.applicationId = h('input', { value: cfg.discordApplicationId || '' })),
    h('label', { class: 'col' }, 'Public key', discordBotIds.publicKey = h('input', { value: cfg.discordPublicKey || '', placeholder: '64 hexadecimal characters' })),
    h('label', { class: 'col' }, 'Guild ID', discordBotIds.guildId = h('input', { value: cfg.discordGuildId || '' })),
    h('label', { class: 'col' }, 'Alert channel ID', discordBotIds.alertChannelId = h('input', { value: cfg.discordAlertChannelId || '' })),
    h('div', { class: 'dim' }, 'Enable Message Content Intent in the Discord Developer Portal and grant the bot View Channel and Send Messages. Text commands: !rust_status, !rust_events, !rust_devices, !rust_chat <message>, !rust_switch <device> <on|off|toggle>. Configure role IDs for text chat and switch commands.'),
    h('div', { class: 'dim' }, `Slash command interactions URL: ${location.origin}/api/discord/interactions. Slash writes can also use Manage Server.`),
    h('details', {}, h('summary', {}, 'Per-command role permissions'), h('div', { class: 'col', style: 'margin-top:6px' }, discordBotRoleRows)),
    h('div', { class: 'row' },
      h('button', { onclick: () => saveDiscordBot(false) }, 'Save bot settings'),
      h('button', { class: 'primary', onclick: () => saveDiscordBot(true) }, 'Save & register slash commands'),
      cfg.discordBotTokenSet ? h('button', { onclick: () => confirm('Remove Discord bot configuration?') && api('DELETE', '/api/settings/discord-bot').then(() => { toast('Discord bot removed.', 'ok'); renderAdmin(body); }).catch(fail) }, 'Remove bot') : null),
    h('h3', {}, 'Steam friends'),
    h('div', { class: 'dim' }, cfg.steamWebApiKeyFromEnvironment ? 'The Steam Web API key is configured in the server environment.' : cfg.steamWebApiKeySet ? 'Steam friends are configured. The stored key is never shown.' : 'Add a Steam Web API key to let linked users choose Steam friends in builder invitations.'),
    h('label', { class: 'col' }, 'Steam Web API key', el.steamKey = h('input', { type: 'password', autocomplete: 'new-password', disabled: cfg.steamWebApiKeyFromEnvironment, placeholder: '32 hexadecimal characters' })),
    h('div', { class: 'row' },
      h('button', { disabled: cfg.steamWebApiKeyFromEnvironment, onclick: async () => { try { await api('PUT', '/api/settings/steam', { apiKey: el.steamKey.value.trim() }); el.steamKey.value = ''; toast('Steam Web API key saved.', 'ok'); renderAdmin(body); } catch (error) { fail(error); } } }, 'Save Steam API key'),
      cfg.steamWebApiKeySet && !cfg.steamWebApiKeyFromEnvironment ? h('button', { onclick: () => api('DELETE', '/api/settings/steam').then(() => { toast('Steam Web API key removed.', 'ok'); renderAdmin(body); }).catch(fail) }, 'Remove Steam API key') : null),
    h('h3', {}, t('Technik')),
    num('pollIntervalMs', t('Abfrage-Intervall (ms)'), 2000, 15000), num('afkMinutes', t('AFK nach (Minuten)'), 1, 120), 
    chk('autoSwitchOnPair', t('Beim Koppeln eines Servers automatisch dorthin wechseln')),
    h('button', { class: 'primary', onclick: save }, t('Einstellungen speichern')),

    h('h3', {}, t('Rust+-Konten (Bot-Konto)')),
    h('div', { class: 'dim' }, t('Der Bot schreibt im Teamchat unter dem Namen des Kontos, mit dem er verbunden ist. Lege für den Bot ein eigenes Konto an, damit Antworten nicht unter deinem Namen erscheinen. Das Konto muss im Spiel im Team sein und Rust besitzen.')),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: async () => { try { const r = await api('POST', '/api/accounts/import-code', {}); nu.importCode.value = r.code; watchImport(r, nu); location.href = `openrustplus://import?app=${encodeURIComponent(location.origin)}&code=${encodeURIComponent(r.code)}`; nu.importExpiry.textContent = 'Continue in Connect. If the request expires, click Connect again.'; } catch (e) { fail(e); } } }, 'Connect Rust account'),
      nu.copyImportBtn = h('button', { class: 'hidden', onclick: () => { nu.importCmd.select(); navigator.clipboard?.writeText(nu.importCmd.value).then(() => toast(t('Befehl kopiert'), 'ok')).catch(() => document.execCommand('copy')); } }, t('Befehl kopieren'))),

    h('div', { class: 'dim' }, 'Install Connect once, then click Connect Rust account. No code entry is needed. Your installation URL and Node.js runtime are included. Chrome or Edge is required.'),
    h('div', { class: 'row' },
      h('a', { href: '/api/connect/download?format=installer', download: 'OpenRustPlus-Setup.exe' }, 'Download Connect installer'),
      h('a', { href: '/api/connect/download?format=installer&checksum=1', download: 'OpenRustPlus-Setup.exe.sha256' }, 'SHA-256 checksum'),
      h('a', { href: '/api/connect/download', download: 'OpenRustPlus-Connect.zip' }, 'Portable ZIP'),
      h('button', { onclick: () => {
        const blob = new Blob([JSON.stringify({ appUrl: location.origin }, null, 2)], { type: 'application/json' });
        const objectUrl = URL.createObjectURL(blob);
        const link = h('a', { href: objectUrl, download: 'OpenRustPlus-server.json' });
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } }, 'Download server profile'),
      h('a', { href: '/tools/rustplus-config.mjs', download: 'rustplus-config.mjs' }, 'Download credential helper')),
    h('input', { readonly: true, value: location.origin, 'aria-label': 'Application URL for Windows Connect' }),
    nu.copyCodeBtn = h('button', { class: 'hidden', onclick: async () => {
      if (Date.now() >= Number(nu.importCode.dataset.expiresAt)) { nu.importCode.value = ''; nu.copyCodeBtn.classList.add('hidden'); nu.importExpiry.textContent = 'Code expired. Create a new one-time code.'; return; }
      try { await navigator.clipboard.writeText(nu.importCode.value); toast('Code copied', 'ok'); }
      catch { nu.importCode.focus(); nu.importCode.select(); toast('Select the code and press Ctrl+C to copy.'); }
    } }, 'Copy code'),
    nu.revokeCodeBtn = h('button', { class: 'hidden', onclick: async () => {
      nu.revokeCodeBtn.disabled = true;
      try {
        const result = await api('POST', '/api/accounts/import-code/revoke', { code: nu.importCode.value });
        importWatch++; nu.importCode.value = ''; nu.importCode.classList.add('hidden');
        nu.copyCodeBtn.classList.add('hidden'); nu.revokeCodeBtn.classList.add('hidden');
        nu.importCmd.classList.add('hidden'); nu.copyImportBtn.classList.add('hidden');
        nu.importExpiry.textContent = result.revoked ? 'Code revoked. Connect can no longer import using this code.' : 'Code is no longer active. It may have expired or already been used.';
      } catch (e) { fail(e); }
      finally { nu.revokeCodeBtn.disabled = false; }
    } }, 'Revoke code'),
    nu.importExpiry = h('div', { class: 'dim', role: 'status', 'aria-live': 'polite' }),
    nu.importCode = h('input', { class: 'hidden', readonly: true, 'aria-label': t('Einmal-Code') }),
    nu.importCmd = h('textarea', { class: 'hidden', readonly: true, rows: 3, 'aria-label': t('Direktimport-Befehl') }),
    ...pair.accounts.map((a) => h('div', { class: 'item' }, h('div', { class: 'top' }, h('span', { class: 'name' }, a.label), h('span', { class: `chip ${a.state === 'verbunden' ? 'ok' : 'warn'}` }, t(a.state)), h('button', { onclick: () => confirm(t('Konto „{label}“ entfernen?', { label: a.label })) && api('DELETE', `/api/accounts/${a.id}`).then(() => renderAdmin(body)).catch(fail) }, '🗑')),
      a.last ? h('div', { class: 'dim' }, t('letzte Nachricht: {type}', { type: a.last.type })) : null)),
    h('details', {}, h('summary', {}, t('Konto hinzufügen (rustplus.config.json)')), h('div', { class: 'col', style: 'margin-top:6px' },
      h('div', { class: 'dim' }, t('Auf einem PC mit Node.js 22 und Chrome oder Edge: Programm herunterladen und mit `node rustplus-config.mjs` starten. Dort mit dem gewünschten Steam-Konto anmelden (für den Bot am besten ein eigenes Konto) und den Inhalt der erzeugten Datei hier einfügen.')),
      h('a', { href: '/tools/rustplus-config.mjs', download: 'rustplus-config.mjs' }, t('rustplus-config.mjs herunterladen')),
      nu.alabel = h('input', { placeholder: t('Bezeichnung (z. B. Bot)') }),
      nu.cfg = h('textarea', { rows: 5, style: 'width:100%;background:var(--panel2);color:inherit;border:1px solid var(--line);border-radius:6px' }),
      h('button', { onclick: () => { let c; try { c = JSON.parse(nu.cfg.value); } catch { return toast(t('Kein gültiges JSON'), true); } api('POST', '/api/accounts', { label: nu.alabel.value, config: c }).then(() => { toast(t('Konto hinzugefügt, Listener läuft')); renderAdmin(body); }).catch(fail); } }, t('Konto speichern')))),
    h('h3', {}, t('Server')),
    h('div', { class: 'dim' }, t('Im Spiel über Rust+ koppeln – der Server erscheint dann hier, zugeordnet zum Konto, das gekoppelt hat. „Verbinden“ wählt, mit welchem Konto der Bot arbeitet.')),
    ...S.servers.map((s) => h('div', { class: 'item' }, h('div', { class: 'top' }, h('span', { class: 'name' }, s.name), h('span', { class: 'chip' }, s.account || 'manuell'), h('span', { class: 'dim' }, `${s.ip}:${s.port}`)),
      h('div', { class: 'row' }, h('button', { disabled: s.id === S.status.serverId && S.status.state === 'connected', onclick: () => api('POST', `/api/servers/${s.id}/connect`).catch(fail) }, t('Verbinden')),
        h('button', { onclick: () => confirm(t('Server entfernen?')) && api('DELETE', `/api/servers/${s.id}`).then(() => renderAdmin(body)).catch(fail) }, '🗑')))),
    h('details', {}, h('summary', {}, t('Server manuell hinzufügen')), h('div', { class: 'col', style: 'margin-top:6px' },
      ...['name', 'ip', 'port', 'playerId', 'playerToken'].map((k) => nu[k] = h('input', { placeholder: { name: 'Name', ip: 'IP / Hostname', port: t('App-Port (Rust+)'), playerId: t('Steam-ID'), playerToken: t('Player-Token') }[k] })),
      h('button', { onclick: () => api('POST', '/api/servers', Object.fromEntries(['name', 'ip', 'port', 'playerId', 'playerToken'].map((k) => [k, nu[k].value]))).then(() => renderAdmin(body)).catch(fail) }, t('Hinzufügen')))),

    h('h3', { id: 'mapSetup' }, t('Karte automatisch von RustMaps')),
    h('div', { class: 'dim' }, 'RustMaps supplies rendered map images, not vanilla .map files. For automatic farming data, open Connect to scan installed Steam libraries for the exact map matching your connected server. Custom maps can still be uploaded manually.'),
    h('label', { class: 'col' }, 'RustMaps API key', el.rk = h('input', { type: 'password', disabled: cfg.rustmapsKeyFromEnvironment, autocomplete: 'off', placeholder: cfg.rustmapsKeySet ? t('•••••• gespeichert (leer lassen = unverändert)') : t('API-Key einfügen') })),
    h('a', { href: 'https://rustmaps.com/dashboard', target: '_blank', rel: 'noopener noreferrer' }, 'Find or reset your RustMaps API key'),
    cfg.rustmapsKeyFromEnvironment ? h('p', { class: 'dim' }, 'The RustMaps API key is supplied by the Docker environment. Update RUSTMAPS_API_KEY on the host to change it.') : null,
    chk('rustmapsAuto', 'Use the RustMaps render automatically when available'),
    h('div', { class: 'box', id: 'mapjobMsg' }, jobText()),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: async () => { if (await save()) { try { const result = await api('POST', '/api/rustmaps/check', {}); toast(`RustMaps is working for map size ${result.size} and seed ${result.seed}.`, 'ok'); } catch (error) { fail(error); } } } }, 'Save key & check RustMaps'),
      cfg.rustmapsKeySet && !cfg.rustmapsKeyFromEnvironment ? h('button', { onclick: () => api('PUT', '/api/settings', { clearRustmapsKey: true }).then(() => { toast(t('Key entfernt'), 'ok'); renderAdmin(body); }).catch(fail) }, t('Key entfernen')) : null),
    h('div', { class: 'row' }, can('admin') ? h('button', { class: 'primary', onclick: () => createMapSyncCode('adminMapSyncCode') }, 'Fetch matching .map file with Connect') : null),
    can('admin') ? h('div', { id: 'adminMapSyncCode', class: 'col' }) : null,
    h('h3', {}, t('Karten-Datei von Hand hochladen')),
    h('div', { class: 'dim' }, t('Status: {s}. Nur nötig bei eigenen Karten oder ohne RustMaps. Die .map-Datei liegt nach dem Beitritt zum Server im Rust-Ordner „maps“ (Name: proceduralmap.<Größe>.<Seed>.<Version>.map). Sie muss zum verbundenen Server passen.', { s: S.resources.available ? t('hinterlegt ({n} Kategorien)', { n: S.resources.cats.length }) : t('keine Karte hinterlegt') })),
    nu.mapf = h('input', { type: 'file', accept: '.map' }),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: async () => {
        const f = nu.mapf.files[0]; if (!f) return toast(t('Bitte zuerst eine .map-Datei wählen'), true);
        try {
          const target = await api('POST', '/api/resources/map/check', { filename: f.name });
          if (target.filenameSeed && !confirm(t('Die Datei meldet Seed {file}, der Server Seed {server}. Nur fortfahren, wenn diese Karte vom aktuell verbundenen Server stammt.', { file: target.filenameSeed, server: target.seed }))) return;
          toast(t('Lade {n} MB hoch und berechne – das kann etwas dauern…', { n: Math.round(f.size / 1e6) }));
          const headers = {
            'Content-Type': 'application/octet-stream',
            'X-Map-Filename': encodeURIComponent(f.name),
            'X-Map-Upload-Target': encodeURIComponent(JSON.stringify({ ...target, requireFilename: false })),
          };
          if (target.filenameSeed) headers['X-Map-Seed-Override'] = 'user-confirmed';
          const r = await fetch('/api/resources/map', { method: 'POST', headers, body: f });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) return toast(errText(j) || t('Fehler'), true);
          toast(t('Fertig: {n} Kategorien', { n: j.categories }));
          map.clearResCache(); await loadResources(); renderAdmin(body);
        } catch (error) { fail(error); }
      } }, t('Hochladen & berechnen')),
      S.resources.available ? h('button', { onclick: () => confirm(t('Gespeicherte Ressourcen-Daten löschen?')) && api('DELETE', '/api/resources').then(async () => { map.clearResCache(); await loadResources(); renderAdmin(body); }).catch(fail) }, t('🗑 Löschen')) : null),
    h('h3', {}, t('Item-Namen (Shops)')),
    h('div', { class: 'row' }, h('span', { class: 'dim' }, t('{n} Items bekannt', { n: S.items })), h('button', { onclick: () => api('POST', '/api/items/refresh').then((r) => { S.items = r.count; toast(t('{n} Items geladen', { n: r.count })); renderAdmin(body); }).catch(fail) }, t('Liste aktualisieren'))),
    h('h3', {}, t('Benutzer')),
    h('table', {}, users.map((u) => h('tr', {}, h('td', { title: u.username }, u.steamId ? `${u.displayName || u.username} (${u.steamId})` : u.username),
      h('td', {}, h('select', { onchange: (e) => api('PATCH', `/api/users/${u.username}`, { role: e.target.value }).catch((er) => { fail(er); renderAdmin(body); }) }, ...['viewer', 'member', 'admin'].map((r) => h('option', { value: r, selected: u.role === r }, r)))),
      h('td', {}, h('button', { title: t('Passwort setzen'), onclick: () => { const p = prompt(t('Neues Passwort für {u} (min. 8 Zeichen):', { u: u.username })); if (p) api('PATCH', `/api/users/${u.username}`, { password: p }).then(() => toast(t('Passwort geändert'), 'ok')).catch(fail); } }, '🔑'),
        h('button', { onclick: () => confirm(t('{u} löschen?', { u: u.username })) && api('DELETE', `/api/users/${u.username}`).then(() => renderAdmin(body)).catch(fail) }, '🗑'))))),
    h('div', { class: 'col' }, nu.u = h('input', { placeholder: t('Neuer Benutzer') }), nu.p = h('input', { type: 'password', placeholder: t('Passwort (min. 8 Zeichen)') }),
      nu.r = h('select', {}, h('option', { value: 'member' }, 'member (darf steuern)'), h('option', { value: 'viewer' }, 'viewer (nur ansehen)'), h('option', { value: 'admin' }, 'admin')),
      h('button', { onclick: () => api('POST', '/api/users', { username: nu.u.value, password: nu.p.value, role: nu.r.value }).then(() => renderAdmin(body)).catch(fail) }, t('Benutzer anlegen'))),
    h('details', {}, h('summary', {}, t('Eigenes Passwort ändern')), h('div', { class: 'col', style: 'margin-top:6px' }, nu.o = h('input', { type: 'password', placeholder: t('Altes Passwort') }), nu.n = h('input', { type: 'password', placeholder: t('Neues Passwort') }),
      h('button', { onclick: () => api('POST', '/api/me/password', { old: nu.o.value, new: nu.n.value }).then(() => toast(t('Passwort geändert'), 'ok')).catch(fail) }, t('Ändern')))),
    h('h3', {}, t('Aktivitätslog')),
    h('div', { class: 'col' }, audit.slice(0, 30).map((a) => h('div', { class: 'dim' }, `${new Date(a.ts).toLocaleString('en-GB')} · ${a.who}: ${a.action}`))),
  );
}

renderTabs(); boot();
let statsRange='wipe',statsCategory='PVP';
function renderTeamStats(){
 const liveMembers = S.team.members || [];
 const online = liveMembers.filter(member => member.isOnline).length;
 const live = h('section',{class:'card team-live-overview'},
   h('h3',{},'Rust+ Team Overview'),
   h('p',{class:'dim'},liveMembers.length ? online+' of '+liveMembers.length+' team members online' : 'No team data from the paired server.'),
   ...liveMembers.map(member => h('div',{class:'row team-live-member'},
     h('strong',{},S.teamProfiles[member.steamId]?.name || member.name),
     h('span',{class:'dim'},member.isOnline ? 'Online' : 'Offline'),
     h('span',{},member.isAlive === true ? 'Alive' : member.isAlive === false ? 'Dead' : 'Unknown'))));
 const content=h('div',{class:'team-stats-content'},h('p',{class:'dim'},'Loading team statistics…'));
 const controls=h('div',{class:'row'},...['wipe','lifetime'].map(range=>h('button',{class:statsRange===range?'primary':'',onclick:()=>{statsRange=range;renderTab();}},range==='wipe'?'Since wipe':'Lifetime')),h('button',{onclick:()=>renderTab()},'Refresh'));
 const category=h('select',{'aria-label':'Statistics category',onchange:event=>{statsCategory=event.target.value;renderTab();}},['PVP','Gathered','Looted','Gambling'].map(value=>h('option',{value,selected:value===statsCategory},value)));controls.append(category);
 const source=h('a',{href:'https://rustfornoobs.com/leaderboard',target:'_blank',rel:'noopener noreferrer'},'RustForNoobs leaderboard');
 const panel=h('section',{class:'card'},h('h3',{},'Team Stats'),controls,content,source);
 const capturedServer=JSON.stringify([S.status.serverId,S.info?.seed,S.info?.wipeTime]);
 api('GET','/api/team/stats?range='+statsRange).then(data=>{
  if(!panel.isConnected||capturedServer!==JSON.stringify([S.status.serverId,S.info?.seed,S.info?.wipeTime]))return;
  if(data.status==='unsupported'){
   panel.replaceChildren(h('h3',{},'Server leaderboard'),h('p',{class:'dim'},'Kills and K/D require a statistics source for this server.'));
   return;
  }
  const rows=data.members||[];
  const labels=statsCategory==='PVP'?['Kills','Deaths','K/D','Scientists','Bradley','Helis','Rockets']:[...new Set(rows.flatMap(m=>(m.categories?.[statsCategory]||[]).map(x=>x.label)))];
  const values=m=>statsCategory==='PVP'?[m.stats?.kills,m.stats?.deaths,m.stats?(m.stats.deaths?m.stats.kills/m.stats.deaths:m.stats.kills).toFixed(2):null,m.stats?.scientists,m.stats?.bradleys,m.stats?.helicopters,m.stats?.rockets]:labels.map(label=>m.categories?.[statsCategory]?.find(x=>x.label===label)?.value);
  const header=h('thead',{},h('tr',{},['Player',...labels].map(x=>h('th',{},x))));
  const tableRows=h('tbody',{},rows.map(m=>h('tr',{},h('td',{},m.name),values(m).map(v=>h('td',{},v??'—')))));
  const table=h('div',{style:'overflow-x:auto'},h('table',{class:'team-stats-table'},header,tableRows));
  content.replaceChildren(h('p',{class:'dim'},data.server+' · '+(data.updatedAt?'Updated '+new Date(data.updatedAt).toLocaleTimeString():'No collected data yet')),h('p',{class:'hint'},data.message||''),table,h('p',{class:'dim'},'— means unavailable, not zero. External leaderboard values are cached for 10 minutes. Chat: !stats [name] [lifetime]. Observed deaths: !deaths.'));


 }).catch(error=>{if(panel.isConnected)content.replaceChildren(h('p',{class:'hint'},error.message));});
 return [live,panel];
}
