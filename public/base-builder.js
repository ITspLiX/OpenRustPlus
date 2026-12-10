import { wallPanels } from './base-wall-geometry.js';
import { fitPerspectiveCamera, projectPerspective, unprojectPerspective } from './base-perspective.js';
import { sessionStillValid } from './session-recovery.js';
import { exportCopyPastePlan, importCopyPastePlan } from './plan-formats.js';
import { fitIsometricCamera, pieceFootprintVertices, pieceIsPlatform, pieceIsWall, projectIsometric, rotateGrid, unprojectIsometric } from './base-geometry.js';
import { analyzeBasePlan } from './base-analysis.js';
import { setupSteamInvite } from './builder-invites.js';
import { BUILD_RESOURCES, calculateBaseEconomy } from './base-economy.js';
import { canWalkBetween, nearbyDoor } from './base-walk.js';
import { normalizeSkinId } from './skin-id.js';

const $ = (s) => document.querySelector(s);
const baseId = new URLSearchParams(location.search).get('id');
const grades = ['twig', 'wood', 'stone', 'metal', 'armored'];
const gradeColors = { twig: '#bd8b4b', wood: '#9f7041', stone: '#adb5be', metal: '#63a9cb', armored: '#cfb34c' };
const labels = {
  foundation: 'Foundation', 'triangle-foundation': 'Triangle foundation', floor: 'Floor', 'triangle-floor': 'Triangle floor',
  wall: 'Wall', 'half-wall': 'Half wall', 'low-wall': 'Low wall', doorway: 'Doorway', window: 'Window', door: 'Door',
  'double-door': 'Double door', stairs: 'Stairs', 'ladder-hatch': 'Ladder hatch', roof: 'Roof', 'triangle-roof': 'Triangle roof',
  'tool-cupboard': 'Tool cupboard', 'storage-box': 'Small box', 'large-box': 'Large box', bed: 'Bed', workbench: 'Workbench',
  furnace: 'Furnace', battery: 'Battery', switch: 'Switch', 'shotgun-trap': 'Shotgun trap', 'flame-turret': 'Flame turret',
  autoturret: 'Auto turret', shelf: 'Shelf', chair: 'Chair', table: 'Table', campfire: 'Campfire', locker: 'Locker',
  'repair-bench': 'Repair bench', 'tesla-coil': 'Tesla coil', 'wooden-barricade': 'Wooden barricade',
  'stone-barricade': 'Stone barricade', 'metal-barricade': 'Metal barricade',
};
const state = { base: null, plan: { revision: 0, pieces: [] }, editors: [], role: 'viewer', canEdit: false, canManage: false, ws: null, selected: new Set(), clipboard: [], operationMode: '',
  rotation: 0, undo: [], redo: [], participants: [], cursorSentAt: 0, view: '2d', projection: 'perspective', cameraAzimuth: 45, cameraElevation: 35, cameraYaw: 0, cameraZoom: 1, cameraOffsetX: 0, cameraOffsetY: 0, isoView: null,
  pointerDrag: null, suppressNextClick: false, walkMode: false, localAvatar: null };
const error = (message) => { $('#builderError').textContent = message || ''; };
async function api(method, url, body) {
  const response = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const result = await response.json().catch(() => ({}));
  if (response.status === 409 && /\/plan(?:\/actions)?$/.test(url)) {
    const latest = await fetch(`/api/bases/${baseId}/plan`, {cache:'no-store'});
    if (latest.ok) { const current = await latest.json(); if (current.plan.revision >= state.plan.revision) state.plan = current.plan; state.undo = []; state.redo = []; remoteEditEpoch++; render(); }
  }
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}
function draw() { return state.view === '3d' ? drawIsometric() : drawPlan2d(); }
function isoCamera(width, height) {
  if (state.projection === 'perspective') return fitPerspectiveCamera(width, height, state.plan.pieces, {azimuth:state.cameraAzimuth,elevation:state.cameraElevation,zoom:state.cameraZoom,offsetX:state.cameraOffsetX,offsetY:state.cameraOffsetY});
  return fitIsometricCamera(width, height, state.plan.pieces, {
    yaw: state.cameraYaw, zoom: state.cameraZoom, offsetX: state.cameraOffsetX, offsetY: state.cameraOffsetY,
  });
}
function drawPlan2d() {
  const canvas = $('#plan'), ctx = canvas.getContext('2d'), ratio = devicePixelRatio || 1;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  canvas.width = width * ratio; canvas.height = height * ratio; ctx.scale(ratio, ratio);
  const cell = Math.min(width, height) / 29, centerX = width / 2, centerY = height / 2;
  ctx.clearRect(0, 0, width, height); ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--panel2') || '#111'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(150,160,175,.2)'; ctx.lineWidth = 1;
  for (let i = -14; i <= 14; i++) {
    ctx.beginPath(); ctx.moveTo(centerX + i * cell, centerY - 14 * cell); ctx.lineTo(centerX + i * cell, centerY + 14 * cell); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(centerX - 14 * cell, centerY + i * cell); ctx.lineTo(centerX + 14 * cell, centerY + i * cell); ctx.stroke();
  }
  const byLevel = new Map();
  for (const p of state.plan.pieces) { if (!byLevel.has(p.level)) byLevel.set(p.level, []); byLevel.get(p.level).push(p); }
  const level = Number($('#pieceLevel').value);
  for (const p of byLevel.get(level) || []) paintPiece(ctx, p, centerX + p.x * cell, centerY + p.y * cell, cell);
  for (const person of visibleParticipants()) {
    const avatar = person.avatar;
    const position = avatar || (person.x == null || person.y == null ? null : { x: person.x, y: person.y, level: 0 });
    if (!position || (avatar && avatar.level !== level)) continue;
    const x = centerX + position.x * cell, y = centerY + position.y * cell;
    if (avatar) {
      const color = person.username === currentUser ? '#ffd166' : '#54c8ff';
      ctx.fillStyle = color; ctx.strokeStyle = '#10212c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, cell * .25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const angle = avatar.facing * Math.PI / 180;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(angle) * cell * .34, y + Math.sin(angle) * cell * .34);
      ctx.lineTo(x + Math.cos(angle + 2.4) * cell * .16, y + Math.sin(angle + 2.4) * cell * .16);
      ctx.lineTo(x + Math.cos(angle - 2.4) * cell * .16, y + Math.sin(angle - 2.4) * cell * .16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`${personName(person)} · F${avatar.level}`, x, y - cell * .4);
    } else {
      ctx.strokeStyle = '#54c8ff'; ctx.lineWidth = 2; ctx.strokeRect(x - cell * .4, y - cell * .4, cell * .8, cell * .8);
      ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(personName(person), x, y - cell * .55);
    }
  }
  if (state.pointerDrag?.mode === 'select' && state.pointerDrag.moved) {
    const a = state.pointerDrag.startPx, b = state.pointerDrag.currentPx || a;
    ctx.fillStyle = 'rgba(41,151,255,.12)'; ctx.strokeStyle = '#2997ff'; ctx.lineWidth = 1.5;
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
}
function colorShade(hex, factor) {
  const n = Number.parseInt(String(hex).replace('#', ''), 16);
  const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * factor))));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}
function isoPolygon(ctx, points, fill, stroke = 'rgba(0,0,0,.7)', lineWidth = 1) {
  if (!points.length || points.some(p => p.visible === false)) return;
  ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}
function drawIsometric() {
  const canvas = $('#plan'), ctx = canvas.getContext('2d'), ratio = devicePixelRatio || 1;
  const width = canvas.clientWidth, height = canvas.clientHeight; if (!width || !height) return;
  canvas.width = width * ratio; canvas.height = height * ratio; ctx.scale(ratio, ratio);
  const view = isoCamera(width, height), unit = view.unit; state.isoView = view;
  const project = (x, y, level = 0) => (view.perspective ? projectPerspective : projectIsometric)(x, y, level, view);
  ctx.clearRect(0, 0, width, height); ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--panel2') || '#111'; ctx.fillRect(0, 0, width, height);
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(150,160,175,.18)';
  for (let i = -13; i <= 13; i++) {
    let a = project(i, -13), b = project(i, 13); if (a.visible !== false && b.visible !== false) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    a = project(-13, i); b = project(13, i); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  const sorted = state.plan.pieces.slice().sort((a, b) => {
    if (view.perspective) return project(b.x,b.y,b.level).depth - project(a.x,a.y,a.level).depth;
    const ar = rotateGrid(a.x, a.y, state.cameraYaw), br = rotateGrid(b.x, b.y, state.cameraYaw);
    return ar.x + ar.y + a.level * 0.15 - br.x - br.y - b.level * 0.15;
  });
  for (const piece of sorted) paintIsoPiece(ctx, piece, project, unit);
  for (const person of visibleParticipants()) {
    const avatar = person.avatar;
    const position = avatar || (person.x == null || person.y == null ? null : { x: person.x, y: person.y, level: 0 });
    if (!position) continue;
    const p = project(position.x, position.y, position.level || 0);
    if (!avatar) {
      ctx.strokeStyle = '#54c8ff'; ctx.lineWidth = 2; ctx.strokeRect(p.x - unit * .18, p.y - unit * .18, unit * .36, unit * .36);
      ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(personName(person), p.x, p.y - unit * .28); continue;
    }
    const color = person.username === currentUser ? '#ffd166' : '#54c8ff', head = unit * 0.12;
    ctx.fillStyle = color; ctx.strokeStyle = '#062b3c'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y - unit * 0.56, head, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x, p.y - unit * 0.42); ctx.lineTo(p.x, p.y - unit * 0.08);
    ctx.moveTo(p.x, p.y - unit * 0.28); ctx.lineTo(p.x - unit * 0.14, p.y - unit * 0.12);
    ctx.moveTo(p.x, p.y - unit * 0.28); ctx.lineTo(p.x + unit * 0.14, p.y - unit * 0.12);
    const direction = {x:Math.cos(avatar.facing * Math.PI / 180), y:Math.sin(avatar.facing * Math.PI / 180)};
    const facing = project(position.x + direction.x * 0.32, position.y + direction.y * 0.32, position.level || 0);
    ctx.moveTo(p.x, p.y - unit * 0.3); ctx.lineTo(facing.x, facing.y - unit * 0.3); ctx.stroke();
    ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(`${personName(person)} · F${avatar.level}`, p.x, p.y - unit * 0.75);
  }
  if (state.pointerDrag?.mode === 'select' && state.pointerDrag.moved) {
    const a = state.pointerDrag.startPx, b = state.pointerDrag.currentPx || a;
    ctx.fillStyle = 'rgba(41,151,255,.12)'; ctx.strokeStyle = '#2997ff'; ctx.lineWidth = 1.5;
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(view.perspective ? `Perspective schematic · ${state.cameraAzimuth}° · elevation ${state.cameraElevation}°` : `Isometric schematic · camera ${['NE', 'SE', 'SW', 'NW'][state.cameraYaw]}`,  12, height - 12);
}
function paintIsoPiece(ctx, p, project, unit) {
  const color = gradeColors[p.grade] || '#888', selected = state.selected.has(p.id);
  const stroke = selected ? '#fff' : 'rgba(0,0,0,.75)', line = selected ? 2.5 : 1;
  if (pieceIsPlatform(p.type)) {
    const offsets = pieceFootprintVertices(p.type, p.rotation);
    const top = offsets.map(([x, y]) => project(p.x + x, p.y + y, p.level));
    const thickness = p.type.includes('foundation') ? 0.24 : 0.1;
    const bottom = offsets.map(([x,y]) => project(p.x+x,p.y+y,p.level-thickness));
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length, a = top[i], b = top[j];
      isoPolygon(ctx, [a, b, bottom[j], bottom[i]], colorShade(color, i === 0 ? 0.58 : 0.72), stroke, line);
    }
    isoPolygon(ctx, top, color, stroke, line);
    return;
  }
  if (pieceIsWall(p.type)) {
    for (const panel of wallPanels(p)) isoPolygon(ctx, panel.vertices.map(([x,y,z]) => project(x,y,z)), colorShade(color, panel.role === 'door' ? .52 : .78), stroke, line);
    return;
  }
  if (p.type === 'roof' || p.type === 'triangle-roof') {
    const center = project(p.x, p.y, p.level + 0.85), back = project(p.x, p.y, p.level + 0.35);
    const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => project(p.x + x, p.y + y, p.level + 0.35));
    for (let i = 0; i < corners.length; i++) isoPolygon(ctx, [corners[i], corners[(i + 1) % 4], center, back], colorShade(color, i % 2 ? 0.68 : 0.84), stroke, line);
    return;
  }
  const size = p.type === 'tool-cupboard' || p.type.includes('box') ? 0.34 : 0.24;
  const top = [project(p.x - size, p.y - size, p.level + size), project(p.x + size, p.y - size, p.level + size), project(p.x + size, p.y + size, p.level + size), project(p.x - size, p.y + size, p.level + size)];
  const bottom = [project(p.x-size,p.y-size,p.level),project(p.x+size,p.y-size,p.level),project(p.x+size,p.y+size,p.level),project(p.x-size,p.y+size,p.level)];
  for (let i = 0; i < top.length; i++) { const j = (i + 1) % top.length; isoPolygon(ctx, [top[i], top[j], bottom[j], bottom[i]], colorShade(color, i % 2 ? 0.62 : 0.78), stroke, line); }
  isoPolygon(ctx, top, color, stroke, line);
  const center = project(p.x, p.y, p.level + size + 0.08);
  ctx.fillStyle = '#111'; ctx.font = `${Math.max(8, unit * 0.2)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(p.type === 'tool-cupboard' ? 'TC' : p.type === 'autoturret' ? 'AT' : '•', center.x, center.y);
}
function paintPiece(ctx, p, x, y, cell) {
  if (p.open && ['door', 'double-door'].includes(p.type)) p = { ...p, type: 'doorway' };
  const fill = gradeColors[p.grade] || '#888', size = cell * .82;
  ctx.save(); ctx.translate(x, y); ctx.rotate((p.rotation || 0) * Math.PI / 2);
  ctx.fillStyle = fill; ctx.strokeStyle = state.selected.has(p.id) ? '#fff' : 'rgba(0,0,0,.75)'; ctx.lineWidth = state.selected.has(p.id) ? 3 : 1.5;
  if (['foundation', 'floor'].includes(p.type)) { ctx.fillRect(-size / 2, -size / 2, size, size); ctx.strokeRect(-size / 2, -size / 2, size, size); }
  else if (['triangle-foundation', 'triangle-floor', 'triangle-roof'].includes(p.type)) { ctx.beginPath(); ctx.moveTo(-size / 2, size / 2); ctx.lineTo(size / 2, size / 2); ctx.lineTo(size / 2, -size / 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (['wall', 'half-wall', 'low-wall', 'doorway', 'window', 'door', 'double-door'].includes(p.type)) { ctx.lineWidth = state.selected.has(p.id) ? 4 : 3; ctx.beginPath(); ctx.moveTo(-size / 2, 0); ctx.lineTo(size / 2, 0); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(0, 0, size * .34, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.font = `${Math.max(10, cell * .52)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#111'; ctx.fillText(p.type === 'tool-cupboard' ? 'TC' : '•', 0, 0); }
  ctx.restore();
}
function summary() {
  const counts = Object.fromEntries(grades.map((g) => [g, 0]));
  for (const piece of state.plan.pieces) counts[piece.grade] = (counts[piece.grade] || 0) + 1;
  $('#summary').replaceChildren(...Object.entries(counts).filter(([, n]) => n).map(([grade, count]) => {
    const row = document.createElement('div'); row.className = 'summary-row'; row.innerHTML = `<span>${grade[0].toUpperCase()}${grade.slice(1)}</span><strong>${count}</strong>`; return row;
  }), (() => { const row = document.createElement('div'); row.className = 'summary-row total'; row.innerHTML = `<span>Total pieces</span><strong>${state.plan.pieces.length}</strong>`; return row; })());
}
function visibleParticipants() {
  const participants = state.participants.slice();
  if (state.localAvatar && currentUser && !participants.some((person) => person.username === currentUser)) {
    participants.push({ username: currentUser, x: null, y: null, avatar: state.localAvatar });
  }
  return participants;
}
function sendAvatar() {
  if (!state.localAvatar || !state.ws || state.ws.readyState !== WebSocket.OPEN) return;
  state.ws.send(JSON.stringify({ t: 'baseWalk', baseId, ...state.localAvatar }));
}
function setWalkMode(enabled) {
  state.walkMode = !!enabled;
  if (state.walkMode && !state.localAvatar) state.localAvatar = { x: 0, y: 0, level: Number($('#pieceLevel').value), facing: 0 };
  if (state.walkMode) sendAvatar();
  renderViewControls(); renderPresence(); draw();
}
function moveAvatar(x, y, level = Number($('#pieceLevel').value), facing = state.localAvatar?.facing || 0) {
  if (!canWalkBetween(state.plan, state.localAvatar, { x, y, level })) { error('Movement blocked by a wall or closed door in this schematic.'); return; }
  error('');
  state.localAvatar = {
    x: Math.round(Math.max(-24, Math.min(24, x)) * 100) / 100,
    y: Math.round(Math.max(-24, Math.min(24, y)) * 100) / 100,
    level: Math.max(-2, Math.min(8, Math.trunc(level))), facing,
  };
  sendAvatar(); renderPresence(); renderViewControls(); draw();
}
function renderStructureIssues() {
  const issues = analyzeBasePlan(state.plan), root = $('#structureIssues');
  $('#issueCount').textContent = issues.length ? `· ${issues.length}` : '· clear';
  if (!issues.length) {
    const note = document.createElement('p'); note.className = 'structure-clear'; note.textContent = 'No obvious planner conflicts found. Checks are approximate.'; root.replaceChildren(note); return;
  }
  const rows = issues.slice(0, 20).map((issue) => {
    const row = document.createElement('div'); row.className = 'structure-issue'; row.textContent = issue.message;
    return row;
  });
  if (issues.length > rows.length) {
    const more = document.createElement('p'); more.className = 'structure-clear'; more.textContent = `${issues.length - rows.length} more checks need review.`; rows.push(more);
  }
  root.replaceChildren(...rows);
}
function renderBuildEconomy() {
  const root = $('#buildEconomy');
  const players = Math.max(0, Math.min(100, Number($('#authorizedPlayers').value) || 0));
  const economy = calculateBaseEconomy(state.plan, { authorizedPlayers: players });
  const resourceLabels = { wood: 'Wood', stones: 'Stones', 'metal fragments': 'Metal fragments', 'high quality metal': 'High quality metal' };
  const section = (title, values) => {
    const heading = document.createElement('h4'); heading.textContent = title;
    const rows = BUILD_RESOURCES.filter((resource) => values[resource] > 0).map((resource) => {
      const row = document.createElement('div'); row.className = 'economy-row';
      const name = document.createElement('span'); name.textContent = resourceLabels[resource];
      const amount = document.createElement('strong'); amount.textContent = Math.ceil(values[resource]).toLocaleString('en-US');
      row.append(name, amount); return row;
    });
    if (!rows.length) { const empty = document.createElement('p'); empty.className = 'dim'; empty.textContent = 'No cost yet.'; rows.push(empty); }
    return [heading, ...rows];
  };
  const coverage = economy.coverage;
  const coverageTitle = document.createElement('h4'); coverageTitle.textContent = 'Tool cupboard coverage';
  const coverageSummary = document.createElement('p'); coverageSummary.className = 'economy-note';
  coverageSummary.textContent = `${coverage.coveredPieces} of ${coverage.coveredPieces + coverage.uncoveredPieces} structural pieces in an estimated TC projection.`;
  const coverageRows = coverage.cupboards.map((tc, index) => {
    const row = document.createElement('div'); row.className = 'economy-row';
    const label = document.createElement('span'); label.textContent = `TC ${index + 1} · ${tc.attached ? `${tc.foundationCount} linked foundations` : 'no nearby foundation'}`;
    const count = document.createElement('strong'); count.textContent = `${tc.coveredPieces} pieces`;
    row.append(label, count); return row;
  });
  if (!coverageRows.length) { const empty = document.createElement('p'); empty.className = 'dim'; empty.textContent = coverage.note; coverageRows.push(empty); }
  const note = document.createElement('p'); note.className = 'economy-note'; note.textContent = coverage.note;
  const excluded = document.createElement('p'); excluded.className = 'economy-note';
  excluded.textContent = economy.excludedPieceCount
    ? `${economy.excludedPieceCount} door/deployable pieces are not included. Actual doors can add upkeep in Rust.`
    : 'Door and deployable costs are not modeled. Actual doors can add upkeep in Rust.';
  const rate = document.createElement('p'); rate.className = 'economy-note';
  rate.textContent = `Vanilla estimate · ${economy.blockCount} priced blocks · ${(economy.averageUpkeepRate * 100).toFixed(1)}% base rate · ${economy.groupTaxPercent}% group tax.`;
  root.replaceChildren(...section('Build cost', economy.buildCost), ...section('Upkeep per 24 hours', economy.upkeep), coverageTitle, coverageSummary, ...coverageRows, note, excluded, rate);
}
function renderViewControls() {
  for (const [id, active] of [['view2d', state.view === '2d'], ['view3d', state.view === '3d']]) {
    const button = $('#' + id); button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
  }
  $('#rotateCamera').classList.toggle('hidden', state.view !== '3d');
  for (const id of ['projectionControl','azimuthControl','elevationControl']) $('#' + id).classList.toggle('hidden', state.view !== '3d' || (id !== 'projectionControl' && state.projection !== 'perspective'));
  const walk = $('#walkMode');
  walk.textContent = state.walkMode ? 'Exit walk mode' : 'Walk base'; walk.classList.toggle('active', state.walkMode); walk.setAttribute('aria-pressed', String(state.walkMode));
  $('#walkStatus').classList.toggle('hidden', !state.walkMode);
  $('#walkStatus').textContent = 'Walk mode: use WASD or arrow keys, or click a destination. Walls and closed doors block schematic movement. Press E near a door to open or close it (editors only). Choose floors from the Floor menu. Other builders see your figure; Rust physics are not simulated.';
  const door = nearbyDoor(state.plan, state.localAvatar);
  $('#interactDoor').classList.toggle('hidden', !state.walkMode);
  $('#interactDoor').disabled = !state.canEdit || !door || doorActionPending;
  $('#interactDoor').textContent = door ? `${door.open ? 'Close' : 'Open'} nearby door (E)` : 'No nearby door (E)';
  $('#viewHint').textContent = state.walkMode
    ? 'Walk mode is active. Building clicks are disabled until you exit walk mode.'
    : state.operationMode === 'move'
    ? 'Move mode: click the new top-left grid cell for the selected group. Escape cancels.'
    : state.operationMode === 'paste'
    ? 'Paste mode: click the new top-left grid cell for the copied group. Escape cancels.'
    : state.view === '3d'
    ? '3D schematic preview. Click empty space to place pieces; Shift-click or Shift-drag to select a group. Ctrl+C copies, Ctrl+V pastes, and Move selected translates the group. Drag to pan, use the wheel to zoom, and Rotate view to orbit. Geometry is approximate.'
    : 'Click an empty grid cell to place a piece. Click to select, Shift-click or Shift-drag to select a group. Ctrl+C copies and Ctrl+V pastes; Move selected translates it. Right-click removes a piece.';
}
function render() {
  const selected = selectedPieces();
  $('#skinId').disabled = $('#applySkin').disabled = !state.canEdit || selected.length !== 1;
  if (document.activeElement !== $('#skinId')) $('#skinId').value = selected.length === 1 ? selected[0].skin || '' : '';
  const door = selectedPieces().length === 1 ? selectedPieces()[0] : null;
  $('#toggleDoor').disabled = !state.canEdit || !['door', 'double-door'].includes(door?.type);
  $('#toggleDoor').textContent = door?.open ? 'Close door' : 'Open door';
  draw(); summary(); renderStructureIssues(); renderBuildEconomy(); renderViewControls();
  $('#undo').disabled = !state.canEdit || !state.undo.length; $('#redo').disabled = !state.canEdit || !state.redo.length;
  $('#pieceGrade').disabled = !state.canEdit || state.selected.size !== 1;
  for (const id of ['moveSelected', 'copySelected', 'deleteSelected']) $('#' + id).disabled = !state.canEdit || !state.selected.size;
}
function setSelection(ids) {
  const valid = new Set(state.plan.pieces.filter((piece) => ids.has(piece.id)).map((piece) => piece.id));
  state.selected = valid;
  const selected = state.plan.pieces.find((piece) => valid.has(piece.id));
  if (valid.size === 1 && selected) $('#pieceGrade').value = selected.grade;
  render();
}
function selectedPieces() { return state.plan.pieces.filter((piece) => state.selected.has(piece.id)); }
let doorActionPending = false;
async function interactWithDoor() {
  const door = nearbyDoor(state.plan, state.localAvatar);
  if (!state.walkMode || !state.canEdit || !door || doorActionPending) return;
  doorActionPending = true; renderViewControls();
  try { await action({ type: 'update', id: door.id, changes: { open: !door.open } }); error(''); }
  catch (e) { error(e.message); }
  finally { doorActionPending = false; renderViewControls(); }
}
$('#interactDoor').onclick = interactWithDoor;
$('#applySkin').onclick = async () => {
  const selected = selectedPieces(); if (!state.canEdit || selected.length !== 1) return;
  try { const skin = normalizeSkinId($('#skinId').value); await action({ type: 'update', id: selected[0].id, changes: { skin } }); error(''); }
  catch (e) { error(e.message); }
};
$('#toggleDoor').onclick = async () => {
  const door = selectedPieces()[0];
  if (!state.canEdit || state.selected.size !== 1 || !['door', 'double-door'].includes(door?.type)) return;
  try { await action({ type: 'update', id: door.id, changes: { open: !door.open } }); } catch (e) { error(e.message); }
};
function copySelection() {
  if (!state.canEdit) return;
  state.clipboard = selectedPieces().map((piece) => ({ ...piece }));
  if (state.clipboard.length) { state.operationMode = 'paste'; renderViewControls(); }
}
async function pasteSelection(x, y, level) {
  if (!state.clipboard.length) return;
  const minX = Math.min(...state.clipboard.map((piece) => piece.x));
  const minY = Math.min(...state.clipboard.map((piece) => piece.y));
  const minLevel = Math.min(...state.clipboard.map((piece) => piece.level));
  const operations = state.clipboard.map((piece) => ({ type: 'place', piece: {
    type: piece.type, x: x + piece.x - minX, y: y + piece.y - minY,
    level: level + piece.level - minLevel, rotation: piece.rotation, grade: piece.grade, skin: piece.skin,
    ...(piece.open === undefined ? {} : { open: piece.open }),
  } }));
  const previous = new Set(state.plan.pieces.map((piece) => piece.id));
  await action({ type: 'batch', operations });
  state.selected = new Set(state.plan.pieces.filter((piece) => !previous.has(piece.id)).map((piece) => piece.id));
  state.operationMode = ''; render();
}
async function moveSelection(x, y, level) {
  const pieces = selectedPieces(); if (!pieces.length) return;
  const dx = x - Math.min(...pieces.map((piece) => piece.x));
  const dy = y - Math.min(...pieces.map((piece) => piece.y));
  const dl = level - Math.min(...pieces.map((piece) => piece.level));
  await action({ type: 'batch', operations: pieces.map((piece) => ({ type: 'update', id: piece.id, changes: { x: piece.x + dx, y: piece.y + dy, level: piece.level + dl } })) });
  state.operationMode = ''; render();
}
async function deleteSelection() {
  const pieces = selectedPieces(); if (!pieces.length) return;
  await action({ type: 'batch', operations: pieces.map((piece) => ({ type: 'remove', id: piece.id })) });
  state.selected.clear(); render();
}
function coordsFromEvent(event) {
  const rect = event.currentTarget.getBoundingClientRect(), level = Number($('#pieceLevel').value);
  if (state.view === '2d') {
    const cell = Math.min(rect.width, rect.height) / 29;
    return { x: Math.round((event.clientX - rect.left - rect.width / 2) / cell), y: Math.round((event.clientY - rect.top - rect.height / 2) / cell), level };
  }
  const view = state.isoView || isoCamera(rect.width, rect.height);
  const point = (view.perspective ? unprojectPerspective : unprojectIsometric)(event.clientX - rect.left, event.clientY - rect.top, level, view);
  if (!point) return {x:Infinity,y:Infinity,level};
  return { x: Math.round(point.x), y: Math.round(point.y), level };
}
let remoteEditEpoch = 0;
async function action(operation, history = true) {
  if (!state.canEdit) throw new Error('You have view-only access to this base.');
  const epoch = remoteEditEpoch;
  const result = await api('POST', `/api/bases/${baseId}/plan/actions`, { ...operation, expectedRevision: state.plan.revision || 0 });
  if (result.plan.revision >= state.plan.revision) state.plan = result.plan;
  if (history && epoch === remoteEditEpoch) { state.undo.push(result.inverse); state.redo = []; }
  render();
  return result;
}
async function undoStack(from, to) {
  if (!from.length) return;
  const inverse = from.pop();
  try { const result = await action(inverse, false); to.push(result.inverse); }
  catch (e) { from.push(inverse); error(e.message); }
  render();
}
function setupSocket() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); state.ws = ws;
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'baseJoin', baseId })); $('#connection').textContent = 'Live'; $('#connection').classList.remove('err'); sendAvatar(); };
  ws.onclose = async (event) => {
    if (state.ws !== ws) return;
    $('#connection').textContent = 'Checking session…';
    const valid = await sessionStillValid(event.code);
    if (state.ws !== ws) return;
    if (!valid) { state.canEdit = false; state.canManage = false; state.walkMode = false; renderAccess(); render(); $('#connection').textContent = 'Session ended'; error('Your session ended. Open OpenRustPlus and sign in again, then reload this builder.'); return; }
    $('#connection').textContent = 'Reconnecting…'; setTimeout(() => { if (state.ws === ws) setupSocket(); }, 1500);
  };
  ws.onmessage = (event) => {
    if (typeof event.data !== 'string') return;
    const msg = JSON.parse(event.data);
  if (msg.t === 'basePlan' && msg.baseId === baseId) { if (msg.editor !== currentUser) { remoteEditEpoch++; state.undo = []; state.redo = []; } if (msg.plan.revision >= state.plan.revision) state.plan = msg.plan; state.selected = new Set([...state.selected].filter((id) => state.plan.pieces.some((piece) => piece.id === id))); render(); }
    if (msg.t === 'baseEditors' && msg.baseId === baseId) { state.editors = msg.editors; state.canEdit = state.role === 'admin' || state.base.createdBy === currentUser || state.editors.includes(currentUser); $('#pieceGrade').disabled = !state.canEdit; renderAccess(); render(); }
    if (msg.t === 'basePresence' && msg.baseId === baseId) { state.participants = msg.participants || []; renderPresence(); draw(); }
  };
}
function renderPresence() {
  const root = $('#participants');
  root.replaceChildren(...visibleParticipants().map((p) => {
    const el = document.createElement('div'); el.className = 'participant';
    const avatar = p.avatar, position = avatar ? `${p.avatar.x.toFixed(2)}, ${p.avatar.y.toFixed(2)} · Floor ${p.avatar.level}` : p.x == null ? '' : `${p.x}, ${p.y}`;
    el.textContent = `${personName(p)}${p.username === currentUser ? ' (you)' : ''}${position ? ` · ${position}` : ''}`; return el;
  }));
}
function renderAccess() {
  const canManage = state.canManage;
  $('#accessText').textContent = state.canEdit ? `You can make changes. Editors: ${state.editors.join(', ')}. Changes appear live.` : 'View only. Ask the base owner to grant you building rights.';
  $('#invite').classList.toggle('hidden', !canManage);
  $('#revoke').classList.toggle('hidden', !canManage || state.editors.length < 2);
}
let currentUser = '', currentDisplayName = '';
const personName = (person) => person.displayName || (person.username === currentUser ? currentDisplayName : '') || person.username;
async function init() {
  if (!baseId) throw new Error('The base link is missing its ID. Open the builder from the shared bases list.');
  const [me, data] = await Promise.all([api('GET', '/api/me'), api('GET', `/api/bases/${baseId}/plan`)]);
  currentUser = me.username; currentDisplayName = me.displayName || me.username; state.role = me.role; state.base = data.base; state.plan = data.plan; state.editors = data.editors || []; state.canEdit = data.canEdit; state.canManage = data.canManageEditors;
  $('#baseName').textContent = data.base.name; $('#baseGrid').textContent = ` · ${data.base.x}, ${data.base.y}`;
  $('#pieceType').replaceChildren(...Object.entries(labels).map(([value, label]) => { const o = document.createElement('option'); o.value = value; o.textContent = label; return o; }));
  $('#pieceGrade').disabled = !state.canEdit; $('#pieceLevel').disabled = false;
  renderAccess(); render(); setupSocket();
  setupSteamInvite({ kind: 'base', resourceId: baseId, canManage: state.canManage });
  window.addEventListener('resize', draw);
$('#authorizedPlayers').addEventListener('input', renderBuildEconomy);
}
$('#plan').addEventListener('click', async (event) => {
  if (state.suppressNextClick) { state.suppressNextClick = false; return; }
  const { x, y, level } = coordsFromEvent(event);
  if (state.walkMode) { moveAvatar(x, y, level); return; }
  if (state.operationMode) {
    try {
      if (state.operationMode === 'move') await moveSelection(x, y, level);
      else if (state.operationMode === 'paste') await pasteSelection(x, y, level);
      error('');
    } catch (e) { error(e.message); }
    return;
  }
  const hit = state.plan.pieces.find((p) => p.level === level && p.x === x && p.y === y);
  if (hit) {
    const next = new Set(event.shiftKey ? state.selected : []);
    if (event.shiftKey && next.has(hit.id)) next.delete(hit.id); else next.add(hit.id);
    setSelection(next); return;
  }
  if (!state.canEdit) return;
  try { await action({ type: 'place', piece: { type: $('#pieceType').value, x, y, level, rotation: state.rotation, grade: $('#pieceGrade').value } }); error(''); }
  catch (e) { error(e.message); }
});
$('#plan').addEventListener('contextmenu', async (event) => {
  event.preventDefault(); if (!state.canEdit || state.walkMode) return;
  const { x, y, level } = coordsFromEvent(event);
  const hit = state.plan.pieces.find((p) => p.level === level && p.x === x && p.y === y); if (!hit) return;
  try { state.selected.delete(hit.id); await action({ type: 'remove', id: hit.id }); error(''); } catch (e) { error(e.message); }
});
$('#pieceGrade').onchange = async (event) => {
  const p = selectedPieces()[0]; if (!p || state.selected.size !== 1 || !state.canEdit) return;
  try { await action({ type: 'update', id: p.id, changes: { grade: event.target.value } }); } catch (e) { error(e.message); }
};
$('#rotate').onclick = () => { state.rotation = (state.rotation + 1) % 4; $('#rotate').textContent = `Rotate · ${state.rotation * 90}°`; };
$('#view2d').onclick = () => { state.view = '2d'; render(); };
$('#view3d').onclick = () => { state.view = '3d'; render(); };
$('#rotateCamera').onclick = () => { state.cameraYaw = (state.cameraYaw + 1) % 4; state.cameraAzimuth = (state.cameraAzimuth + 45) % 360; $('#cameraAzimuth').value = state.cameraAzimuth; draw(); };
$('#projection').onchange = (e) => { state.projection = e.target.value; state.isoView = null; render(); };
$('#cameraAzimuth').oninput = (e) => { state.cameraAzimuth = Number(e.target.value); draw(); };
$('#cameraElevation').oninput = (e) => { state.cameraElevation = Number(e.target.value); draw(); };
$('#walkMode').onclick = () => setWalkMode(!state.walkMode);
$('#undo').onclick = () => undoStack(state.undo, state.redo);
$('#redo').onclick = () => undoStack(state.redo, state.undo);
$('#selectAll').onclick = () => setSelection(new Set(state.plan.pieces.map((piece) => piece.id)));
$('#clearSelection').onclick = () => setSelection(new Set());
$('#moveSelected').onclick = () => { state.operationMode = 'move'; renderViewControls(); };
$('#copySelected').onclick = copySelection;
$('#deleteSelected').onclick = () => deleteSelection().catch((e) => error(e.message));
$('#invite').onclick = async () => {
  const username = prompt('OpenRustPlus username to invite:'); if (!username?.trim()) return;
  try { const result = await api('PUT', `/api/bases/${baseId}/editors`, { username: username.trim(), allow: true }); state.editors = result.editors; error(''); }
  catch (e) { error(e.message); }
};
$('#revoke').onclick = async () => {
  const removable = state.editors.filter((name) => name !== state.base.createdBy);
  const username = prompt(`Remove edit rights from which user?\n${removable.join(', ')}`); if (!username?.trim()) return;
  try { const result = await api('PUT', `/api/bases/${baseId}/editors`, { username: username.trim(), allow: false }); state.editors = result.editors; error(''); renderAccess(); }
  catch (e) { error(e.message); }
};
$('#export').onclick = () => {
  const file = new Blob([JSON.stringify({ format: 'openrustplus-base-plan', version: 1, base: state.base, plan: state.plan }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = `${state.base.name.replace(/[^\w-]+/g, '-')}-plan.json`; a.click(); URL.revokeObjectURL(a.href);
};
$('#exportCopyPaste').onclick = () => {
  try {
    const { file, report } = exportCopyPastePlan(state.plan);
    if (!confirm(`Export ${report.exported} pieces as uMod CopyPaste JSON?\n\n${report.warnings.join('\n\n')}`)) return;
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${state.base.name.replace(/[^\w-]+/g, '-')}-copypaste.json`; a.click(); URL.revokeObjectURL(a.href);
  } catch (e) { error(e.message); }
};
$('#import').onclick = () => { if (!state.canEdit) return error('You need edit access to import a plan.'); $('#planFile').click(); };
$('#planFile').onchange = async (event) => {
  const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
  try {
    if (file.size > 20_000_000) throw new Error('Plan files must be smaller than 20 MB.');
    const expectedRevision = state.plan.revision || 0;
    const data = JSON.parse(await file.text());
    let plan, report = null, source;
    if (data.format === 'openrustplus-base-plan' && data.version === 1 && data.plan) { plan = data.plan; source = String(data.base?.name || file.name).slice(0, 80); }
    else { const converted = importCopyPastePlan(data); plan = converted.plan; report = converted.report; source = file.name; }
    const details = report?.warnings.length ? `\n\nConversion notes:\n• ${report.warnings.join('\n• ')}` : '';
    if (!confirm(`Replace the current plan with ${plan.pieces?.length || 0} pieces from “${source}”?${details}`)) return;
    const result = await api('PUT', `/api/bases/${baseId}/plan`, { plan, expectedRevision });
    state.plan = result.plan; state.undo = []; state.redo = []; state.selected.clear(); render(); error('');
    if (report) alert(`Imported ${report.imported} pieces. ${report.unsupported} unsupported and ${report.invalid} invalid entities skipped; ${report.quantized} positions rounded.`);
  } catch (e) { error(e.message); }
};
$('#pieceLevel').onchange = () => {
  if (state.walkMode && state.localAvatar) moveAvatar(state.localAvatar.x, state.localAvatar.y, Number($('#pieceLevel').value));
  else draw();
};
$('#plan').addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || state.walkMode) return;
  const rect = event.currentTarget.getBoundingClientRect();
  if (event.shiftKey) {
    state.pointerDrag = { mode: 'select', startCell: coordsFromEvent(event), startPx: { x: event.clientX - rect.left, y: event.clientY - rect.top }, currentPx: { x: event.clientX - rect.left, y: event.clientY - rect.top }, startX: event.clientX, startY: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId); return;
  }
  if (state.view !== '3d') return;
  state.pointerDrag = { mode: 'pan', x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false };
  event.currentTarget.setPointerCapture(event.pointerId);
});
$('#plan').addEventListener('pointerup', (event) => {
  const drag = state.pointerDrag; state.pointerDrag = null;
  if (!drag || !drag.moved) return;
  if (drag.mode === 'select') {
    const endCell = coordsFromEvent(event);
    const minX = Math.min(drag.startCell.x, endCell.x), maxX = Math.max(drag.startCell.x, endCell.x);
    const minY = Math.min(drag.startCell.y, endCell.y), maxY = Math.max(drag.startCell.y, endCell.y);
    const ids = new Set(state.selected);
    for (const piece of state.plan.pieces) if (piece.level === drag.startCell.level && piece.x >= minX && piece.x <= maxX && piece.y >= minY && piece.y <= maxY) ids.add(piece.id);
    state.suppressNextClick = true; setSelection(ids); return;
  }
  state.cameraOffsetX += event.clientX - drag.x; state.cameraOffsetY += event.clientY - drag.y;
  state.suppressNextClick = true; draw();
});
$('#plan').addEventListener('pointercancel', () => { state.pointerDrag = null; });
$('#plan').addEventListener('wheel', (event) => {
  if (state.view !== '3d') return;
  event.preventDefault();
  state.cameraZoom = Math.max(0.55, Math.min(2.5, state.cameraZoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
  draw();
}, { passive: false });
$('#plan').addEventListener('pointermove', (event) => {
  if (state.pointerDrag) {
    const dx = event.clientX - state.pointerDrag.startX, dy = event.clientY - state.pointerDrag.startY;
    if (Math.hypot(dx, dy) > 4) state.pointerDrag.moved = true;
    if (state.pointerDrag.mode === 'select') {
      const rect = event.currentTarget.getBoundingClientRect();
      state.pointerDrag.currentPx = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      if (state.pointerDrag.moved) draw();
      return;
    }
    if (state.pointerDrag.moved) {
      state.cameraOffsetX += event.clientX - state.pointerDrag.x; state.cameraOffsetY += event.clientY - state.pointerDrag.y;
      state.pointerDrag.x = event.clientX; state.pointerDrag.y = event.clientY; draw();
    }
    return;
  }
  if (state.walkMode) return;
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN || Date.now() - state.cursorSentAt < 100) return;
  state.cursorSentAt = Date.now(); const { x, y } = coordsFromEvent(event);
  state.ws.send(JSON.stringify({ t: 'baseCursor', baseId, x, y }));
});
window.addEventListener('keydown', (event) => {
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName || '')) return;
  const command = event.ctrlKey || event.metaKey;
  if (command && event.key.toLowerCase() === 'c') { event.preventDefault(); copySelection(); return; }
  if (command && event.key.toLowerCase() === 'v') { if (state.clipboard.length && state.canEdit) { event.preventDefault(); state.operationMode = 'paste'; renderViewControls(); } return; }
  if (command && event.key.toLowerCase() === 'a') { event.preventDefault(); setSelection(new Set(state.plan.pieces.map((piece) => piece.id))); return; }
  if (event.key === 'Escape' && state.operationMode) { state.operationMode = ''; renderViewControls(); return; }
  if (event.key === 'Escape' && state.selected.size) { setSelection(new Set()); return; }
  if ((event.key === 'Delete' || event.key === 'Backspace') && state.selected.size && state.canEdit) { event.preventDefault(); deleteSelection().catch((e) => error(e.message)); return; }
  if (!state.walkMode || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key.toLowerCase() === 'e') { event.preventDefault(); if (!event.repeat) void interactWithDoor(); return; }
  const moves = {
    w: [0, -0.125, 270], ArrowUp: [0, -0.125, 270],
    s: [0, 0.125, 90], ArrowDown: [0, 0.125, 90],
    a: [-0.125, 0, 180], ArrowLeft: [-0.125, 0, 180],
    d: [0.125, 0, 0], ArrowRight: [0.125, 0, 0],
  };
  const move = moves[event.key.toLowerCase()] || moves[event.key];
  if (!move) return;
  event.preventDefault();
  const avatar = state.localAvatar || { x: 0, y: 0, level: Number($('#pieceLevel').value), facing: 0 };
  moveAvatar(avatar.x + move[0], avatar.y + move[1], avatar.level, move[2]);
});
window.addEventListener('beforeunload', () => state.ws?.close());
init().catch((e) => { error(e.message); $('#connection').textContent = 'Offline'; });
