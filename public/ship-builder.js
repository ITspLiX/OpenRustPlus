import { sessionStillValid } from './session-recovery.js';
import { setupSteamInvite } from './builder-invites.js';
import { updateShipKeys, shipControlsFromKeys } from './ship-controls.js';
import { advanceVoyage } from './ship-voyage.js';

const $ = (s) => document.querySelector(s);
const shipId = new URLSearchParams(location.search).get('id');
const types = {
  'hull-bow': 'Hull bow', 'hull-mid': 'Hull section', 'hull-stern': 'Hull stern', deck: 'Deck', wall: 'Wall', stairs: 'Stairs', wheel: 'Steering wheel',
  sail: 'Sail', engine: 'Small engine', anchor: 'Anchor', cannon: 'Cannon', plank: 'Plank', ramp: 'Small ramp', 'ladder-hatch': 'Ladder hatch',
  door: 'Door', locker: 'Locker', box: 'Storage box', 'repair-bench': 'Repair bench', barricade: 'Barricade', battery: 'Battery', switch: 'Switch',
  'tesla-coil': 'Tesla coil', 'shotgun-trap': 'Shotgun trap',
};
const state = { ship: null, plan: { revision: 0, pieces: [] }, editors: [], canEdit: false, canManage: false, user: '', ws: null, selected: null,
  rotation: 0, undo: [], redo: [], participants: [], driver: null, controls: { throttle: 0, steering: 0 }, keys: new Set(), simulation: null, simRefresh: null };
const err = (message) => { $('#builderError').textContent = message || ''; };
async function api(method, url, body) {
  const response = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 409 && /\/plan(?:\/actions)?$/.test(url)) {
    const latest = await fetch(`/api/ships/${shipId}/plan`, {cache:'no-store'});
    if (latest.ok) { const current = await latest.json(); if (current.plan.revision >= state.plan.revision) state.plan = current.plan; state.undo = []; state.redo = []; remoteEditEpoch++; render(); }
  }
  const json = await response.json().catch(() => ({})); if (!response.ok) throw new Error(json.error || `Request failed (${response.status})`); return json;
}
function draw() {
  const canvas = $('#plan'), ctx = canvas.getContext('2d'), ratio = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return; canvas.width = w * ratio; canvas.height = h * ratio; ctx.scale(ratio, ratio);
  const cell = Math.min(w, h) / 15, cx = w / 2, cy = h / 2; ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--panel2') || '#111'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(150,160,175,.26)';
  for (let i = -7; i <= 7; i++) { ctx.beginPath(); ctx.moveTo(cx + i * cell, cy - 7 * cell); ctx.lineTo(cx + i * cell, cy + 7 * cell); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx - 7 * cell, cy + i * cell); ctx.lineTo(cx + 7 * cell, cy + i * cell); ctx.stroke(); }
  for (const p of state.plan.pieces) paint(ctx, p, cx + p.x * cell, cy + p.y * cell, cell);
  for (const p of state.participants) if (p.x != null && p.username !== state.user) {
    const x = cx + p.x * cell, y = cy + p.y * cell; ctx.strokeStyle = '#54c8ff'; ctx.lineWidth = 2; ctx.strokeRect(x - cell * .4, y - cell * .4, cell * .8, cell * .8);
    ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(p.displayName || p.username, x, y - cell * .55);
  }
}
function paint(ctx, p, x, y, cell) {
  const size = cell * .78; ctx.save(); ctx.translate(x, y); ctx.rotate(p.rotation * Math.PI / 4);
  ctx.fillStyle = p.grade === 'metal' ? '#6295b5' : '#a77a4c'; ctx.strokeStyle = p.id === state.selected ? '#fff' : '#202020'; ctx.lineWidth = p.id === state.selected ? 3 : 1.5;
  if (p.type.startsWith('hull-')) { ctx.fillRect(-size * .45, -size * .4, size * .9, size * .8); ctx.strokeRect(-size * .45, -size * .4, size * .9, size * .8); }
  else if (['deck', 'wall', 'door', 'stairs', 'plank', 'ramp', 'barricade'].includes(p.type)) { ctx.beginPath(); ctx.moveTo(-size / 2, 0); ctx.lineTo(size / 2, 0); ctx.stroke(); }
  else if (p.type === 'sail') { ctx.fillStyle = '#5fa9ed'; ctx.beginPath(); ctx.moveTo(0, -size * .45); ctx.lineTo(size * .3, size * .35); ctx.lineTo(-size * .3, size * .35); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, size * .35); ctx.lineTo(0, -size * .3); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(0, 0, size * .34, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = `${Math.max(9, cell * .35)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(({ wheel: 'W', engine: 'E', anchor: 'A', cannon: 'C' })[p.type] || '•', 0, 0); }
  ctx.restore();
}
function renderSummary() {
  const counts = Object.fromEntries(Object.keys(types).map((key) => [key, 0]));
  for (const p of state.plan.pieces) counts[p.type]++;
  $('#summary').replaceChildren(...Object.entries(counts).filter(([, n]) => n).map(([type, n]) => {
    const row = document.createElement('div'); row.className = 'summary-row'; row.innerHTML = `<span>${types[type]}</span><strong>${n}</strong>`; return row;
  }), (() => { const row = document.createElement('div'); row.className = 'summary-row total'; row.innerHTML = `<span>Total pieces</span><strong>${state.plan.pieces.length}</strong>`; return row; })());
  $('#undo').disabled = !state.canEdit || !state.undo.length; $('#redo').disabled = !state.canEdit || !state.redo.length;
}
function renderAccess() {
  $('#accessText').textContent = state.canEdit ? `Editors: ${state.editors.join(', ')} · shared live session` : 'View only. Ask the ship owner for building rights.';
  $('#invite').classList.toggle('hidden', !state.canManage); $('#revoke').classList.toggle('hidden', !state.canManage || state.editors.filter((name) => name !== state.ship.createdBy).length === 0);
  $('#pieceGrade').disabled = !state.canEdit || !!state.driver; $('#takeWheel').disabled = !state.canEdit || !!state.driver;
  $('#takeWheel').classList.toggle('hidden', state.driver === state.user); $('#releaseWheel').classList.toggle('hidden', state.driver !== state.user);
  $('#driverStatus').textContent = state.driver ? `Driven by ${state.participants.find((person) => person.username === state.driver)?.displayName || (state.driver === state.user ? state.displayName : state.driver)}` : 'No driver';
}
function render() { draw(); renderSummary(); renderAccess(); }
let remoteEditEpoch = 0;
async function perform(op, record = true) {
  if (!state.canEdit || state.driver) throw new Error('Ship building is locked while the ship is being driven.');
  const epoch = remoteEditEpoch;
  const result = await api('POST', `/api/ships/${shipId}/plan/actions`, { ...op, expectedRevision: state.plan.revision || 0 }); if (result.plan.revision >= state.plan.revision) { state.plan = result.plan; state.simulation = result.simulation; }
  if (record && epoch === remoteEditEpoch) { state.undo.push(result.inverse); state.redo = []; } render(); updateSimDisplay(); return result;
}
async function history(from, to) {
  if (!from.length) return; const op = from.pop();
  try { const result = await perform(op, false); to.push(result.inverse); } catch (e) { from.push(op); err(e.message); } render();
}
function renderParticipants() {
  $('#participants').replaceChildren(...state.participants.map((p) => { const row = document.createElement('div'); row.className = 'participant'; row.textContent = `${p.displayName || (p.username === state.user ? state.displayName : p.username)}${p.username === state.user ? ' (you)' : ''}`; return row; }));
}
function connectSocket() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); state.ws = ws;
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'shipJoin', shipId })); $('#connection').textContent = 'Live'; };
  ws.onclose = async (event) => {
    if (closed || state.ws !== ws) return;
    state.driver = null; resetDrivingControls(); renderAccess(); $('#connection').textContent = 'Checking session…';
    const valid = await sessionStillValid(event.code);
    if (closed || state.ws !== ws) return;
    if (!valid) { state.canEdit = false; state.canManage = false; renderAccess(); $('#connection').textContent = 'Session ended'; err('Your session ended. Open OpenRustPlus and sign in again, then reload this builder.'); return; }
    $('#connection').textContent = 'Reconnecting…'; setTimeout(() => { if (!closed && state.ws === ws) connectSocket(); }, 1500);
  };
  ws.onmessage = (event) => {
    if (typeof event.data !== 'string') return; const m = JSON.parse(event.data);
    if (m.t === 'shipPlan' && m.shipId === shipId) { if (m.editor !== state.user) { remoteEditEpoch++; state.undo = []; state.redo = []; } if (m.plan.revision >= state.plan.revision) state.plan = m.plan; render(); requestSimulation(); }
    if (m.t === 'shipEditors' && m.shipId === shipId) { state.editors = m.editors; state.canEdit = state.role === 'admin' || state.ship.createdBy === state.user || state.editors.includes(state.user); renderAccess(); }
    if (m.t === 'shipPresence' && m.shipId === shipId) { state.participants = m.participants || []; renderParticipants(); renderAccess(); draw(); }
    if (m.t === 'shipDrive' && m.shipId === shipId) { if (m.error) err(m.error); if (state.driver !== m.driver) state.keys.clear(); state.driver = m.driver; state.controls = m.controls || { throttle: 0, steering: 0 }; renderAccess(); requestSimulation(); }
    if (m.t === 'shipDriveInput' && m.shipId === shipId) { state.controls = { throttle: m.throttle, steering: m.steering }; requestSimulation(); }
  };
}
let closed = false, currentSettings = {}, simulationRequest = 0;
let voyageRunning = false, voyagePosition = { x: 0, y: 0 }, voyageTrail = [{ x: 0, y: 0 }], voyageTime = null;
function drawVoyage() {
  const canvas = $('#voyage'), ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const points = [...voyageTrail, voyagePosition], xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((w - 40) / Math.max(30, maxX - minX), (h - 40) / Math.max(20, maxY - minY));
  const project = (p) => ({ x: w / 2 + (p.x - (minX + maxX) / 2) * scale, y: h / 2 + (p.y - (minY + maxY) / 2) * scale });
  ctx.strokeStyle = '#56c7ff'; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach((p, i) => { const screen = project(p); if (i) ctx.lineTo(screen.x, screen.y); else ctx.moveTo(screen.x, screen.y); }); ctx.stroke();
  const ship = project(voyagePosition); ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate((state.simulation?.heading || 0) * Math.PI / 180);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill(); ctx.restore();
  $('#voyageStatus').textContent = `${voyageRunning ? 'Running' : 'Paused'} · ${Math.hypot(voyagePosition.x, voyagePosition.y).toFixed(1)} m from start`;
}
function animateVoyage(time) {
  if (closed) return;
  if (voyageRunning && !document.hidden && voyageTime !== null) {
    voyagePosition = advanceVoyage(voyagePosition, state.simulation, (time - voyageTime) / 1000);
    const last = voyageTrail[voyageTrail.length - 1];
    if (Math.hypot(last.x - voyagePosition.x, last.y - voyagePosition.y) >= .5) { voyageTrail.push({ ...voyagePosition }); if (voyageTrail.length > 2000) voyageTrail.shift(); }
    drawVoyage();
  }
  voyageTime = time; requestAnimationFrame(animateVoyage);
}
$('#voyageToggle').onclick = () => { voyageRunning = !voyageRunning; voyageTime = null; $('#voyageToggle').textContent = voyageRunning ? 'Pause preview' : 'Start preview'; drawVoyage(); };
$('#voyageReset').onclick = () => { voyagePosition = { x: 0, y: 0 }; voyageTrail = [{ x: 0, y: 0 }]; voyageTime = null; drawVoyage(); };
drawVoyage(); requestAnimationFrame(animateVoyage);
async function refreshSimulation() {
  const request = ++simulationRequest;
  const query = new URLSearchParams({ windDirection: $('#windDirection').value, windStrength: String(Number($('#windStrength').value) / 100),
    sailsDeployed: $('#sailsDeployed').checked ? '1' : '0', enginesRunning: $('#enginesRunning').checked ? '1' : '0', anchorDropped: $('#anchorDropped').checked ? '1' : '0',
    shallowWater: $('#shallowWater').checked ? '1' : '0', throttle: String(state.controls.throttle || 0), steering: String(state.controls.steering || 0) });
  try { const result = await api('GET', `/api/ships/${shipId}/simulation?${query}`); if (request !== simulationRequest) return; state.simulation = result; updateSimDisplay(); } catch (e) { if (request === simulationRequest) err(e.message); }
}
function requestSimulation() { simulationRequest++; clearTimeout(state.simRefresh); state.simRefresh = setTimeout(refreshSimulation, 100); }
function updateSimDisplay() {
  for (const [id, type] of [['anchorDropped', 'anchor'], ['sailsDeployed', 'sail'], ['enginesRunning', 'engine']]) {
    const installed = state.plan.pieces.some((piece) => piece.type === type);
    $('#' + id).disabled = !installed;
    $('#' + id).title = installed ? '' : `Add ${type === 'anchor' ? 'an anchor' : type === 'sail' ? 'a sail' : 'an engine'} to use this control.`;
  }
  const s = state.simulation; if (!s) return;
  const values = [['Estimated speed', `${s.speed} m/s`], ['Course', `${s.heading}°`], ['Hull cells', s.hullCells], ['Estimated mass', s.mass],
    ['Cannonballs to sink', s.sinkingItems?.cannonballs ?? '—'], ['C4 to sink', s.sinkingItems?.c4 ?? '—'], ['Rockets to sink', s.sinkingItems?.rockets ?? '—']];
  $('#simStats').replaceChildren(...values.map(([label, value]) => { const row = document.createElement('div'); row.className = 'summary-row'; row.innerHTML = `<span>${label}</span><strong>${value}</strong>`; return row; }));
}
async function init() {
  if (!shipId) throw new Error('The ship link is missing its ID. Open the shipyard from the Ships tab.');
  const [me, data] = await Promise.all([api('GET', '/api/me'), api('GET', `/api/ships/${shipId}/plan`)]);
  state.user = me.username; state.displayName = me.displayName || me.username; state.role = me.role; state.ship = data.ship; state.plan = data.plan; state.editors = data.editors || []; state.canEdit = data.canEdit; state.canManage = data.canManageEditors; state.driver = data.lockedBy;
  $('#shipName').textContent = data.ship.name; $('#plotName').textContent = ` · ${data.ship.plotName}`; $('#pieceType').replaceChildren(...Object.entries(types).map(([value, label]) => { const o = document.createElement('option'); o.value = value; o.textContent = label; return o; }));
  render(); connectSocket(); requestSimulation(); window.addEventListener('resize', draw);
  setupSteamInvite({ kind: 'ship', resourceId: shipId, canManage: state.canManage });
}
function toGrid(event) { const rect = $('#plan').getBoundingClientRect(), cell = Math.min(rect.width, rect.height) / 15; return { x: Math.round((event.clientX - rect.left - rect.width / 2) / cell), y: Math.round((event.clientY - rect.top - rect.height / 2) / cell) }; }
$('#plan').onclick = async (event) => {
  const { x, y } = toGrid(event), level = Number($('#pieceLevel').value), hit = state.plan.pieces.find((p) => p.x === x && p.y === y && p.level === level);
  if (hit) { state.selected = hit.id; state.rotation = hit.rotation; $('#pieceGrade').value = hit.grade; $('#rotate').textContent = `Rotate · ${state.rotation * 45}°`; render(); return; }
  try { await perform({ type: 'place', piece: { type: $('#pieceType').value, x, y, level, rotation: state.rotation, grade: $('#pieceGrade').value } }); err(''); } catch (e) { err(e.message); }
};
$('#plan').oncontextmenu = async (event) => {
  event.preventDefault(); const { x, y } = toGrid(event), level = Number($('#pieceLevel').value), hit = state.plan.pieces.find((p) => p.x === x && p.y === y && p.level === level);
  if (!hit) return; try { state.selected = null; await perform({ type: 'remove', id: hit.id }); err(''); } catch (e) { err(e.message); }
};
$('#pieceGrade').onchange = async (event) => { const p = state.plan.pieces.find((piece) => piece.id === state.selected); if (!p) return; try { await perform({ type: 'update', id: p.id, changes: { grade: event.target.value } }); } catch (e) { err(e.message); } };
$('#pieceLevel').onchange = draw;
$('#rotate').onclick = async () => {
  const p = state.plan.pieces.find((piece) => piece.id === state.selected);
  if (p && state.canEdit) { try { await perform({ type: 'update', id: p.id, changes: { rotation: (p.rotation + 1) % 8 } }); state.rotation = (p.rotation + 1) % 8; } catch (e) { err(e.message); } }
  else { state.rotation = (state.rotation + 1) % 8; }
  $('#rotate').textContent = `Rotate · ${state.rotation * 45}°`;
};
$('#undo').onclick = () => history(state.undo, state.redo); $('#redo').onclick = () => history(state.redo, state.undo);
$('#invite').onclick = async () => { const username = prompt('OpenRustPlus username to invite:'); if (!username?.trim()) return; try { const r = await api('PUT', `/api/ships/${shipId}/editors`, { username: username.trim(), allow: true }); state.editors = r.editors; renderAccess(); err(''); } catch (e) { err(e.message); } };
$('#revoke').onclick = async () => { const users = state.editors.filter((name) => name !== state.ship.createdBy); const username = prompt(`Remove edit rights from which user?\n${users.join(', ')}`); if (!username?.trim()) return; try { const r = await api('PUT', `/api/ships/${shipId}/editors`, { username: username.trim(), allow: false }); state.editors = r.editors; renderAccess(); } catch (e) { err(e.message); } };
$('#export').onclick = () => { const a = document.createElement('a'), blob = new Blob([JSON.stringify({ format: 'openrustplus-ship-plan', version: 1, ship: state.ship, plan: state.plan }, null, 2)], { type: 'application/json' }); a.href = URL.createObjectURL(blob); a.download = `${state.ship.name.replace(/[^\w-]+/g, '-')}-ship.json`; a.click(); URL.revokeObjectURL(a.href); };
$('#import').onclick = () => { if (!state.canEdit || state.driver) return err('Release the wheel and request edit access before importing a plan.'); $('#planFile').click(); };
$('#planFile').onchange = async (event) => {
  const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error('Plan files must be smaller than 2 MB.');
    const expectedRevision = state.plan.revision || 0;
    const data = JSON.parse(await file.text());
    if (data.format !== 'openrustplus-ship-plan' || data.version !== 1 || !data.plan) throw new Error('Unsupported plan file. Choose an OpenRustPlus ship plan export.');
    if (!confirm(`Replace this ship plan with ${data.plan.pieces?.length || 0} pieces from “${String(data.ship?.name || file.name).slice(0, 80)}”?`)) return;
    const result = await api('PUT', `/api/ships/${shipId}/plan`, { plan: data.plan, expectedRevision });
    state.plan = result.plan; state.simulation = result.simulation; state.undo = []; state.redo = []; state.selected = null; render(); updateSimDisplay(); err('');
  } catch (e) { err(e.message); }
};
$('#takeWheel').onclick = () => state.ws?.send(JSON.stringify({ t: 'shipDriveStart', shipId })); $('#releaseWheel').onclick = () => state.ws?.send(JSON.stringify({ t: 'shipDriveStop', shipId }));
for (const id of ['windDirection', 'windStrength', 'sailsDeployed', 'enginesRunning', 'anchorDropped', 'shallowWater']) $( '#' + id).addEventListener('input', () => { $('#windDirText').value = `${$('#windDirection').value}°`; $('#windText').value = `${$('#windStrength').value}%`; requestSimulation(); });
const keyControl = (event, down) => {
  if (state.driver !== state.user) return;
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName || '') || event.target?.isContentEditable;
  if (!updateShipKeys(state.keys, event.key, down, typing)) return;
  if (!typing) event.preventDefault();
  state.controls = shipControlsFromKeys(state.keys); requestSimulation();
};
function resetDrivingControls() {
  if (state.driver && state.driver !== state.user) { state.keys.clear(); return; }
  state.keys.clear(); state.controls = { throttle: 0, steering: 0 };
  if (state.driver === state.user && state.ws?.readyState === WebSocket.OPEN) state.ws.send(JSON.stringify({ t: 'shipDriveInput', shipId, ...state.controls }));
  requestSimulation();
}
window.addEventListener('blur', resetDrivingControls);
document.addEventListener('visibilitychange', () => { if (document.hidden) resetDrivingControls(); });
window.addEventListener('keydown', (e) => keyControl(e, true)); window.addEventListener('keyup', (e) => keyControl(e, false));
setInterval(() => { if (state.driver === state.user && state.ws?.readyState === WebSocket.OPEN) state.ws.send(JSON.stringify({ t: 'shipDriveInput', shipId, ...state.controls })); }, 120);
window.addEventListener('beforeunload', () => { closed = true; if (state.driver === state.user) state.ws?.send(JSON.stringify({ t: 'shipDriveStop', shipId })); state.ws?.close(); });
init().catch((e) => { err(e.message); $('#connection').textContent = 'Offline'; });
