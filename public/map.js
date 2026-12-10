// Karten-Canvas: Pan/Zoom, Grid, Marker, Heatmap-Overlay
import { farmingSelection } from './farming-categories.js';
import { baseMapMismatch } from './base-map-identity.js';
import { monumentLabelForToken } from './monument-labels.js';
import { referenceCalloutsForLayout, findLaunchSite, isLaunchSiteToken, LAUNCH_SITE_CALLOUTS, launchSiteCalloutWorldPosition, shouldShowLaunchSiteCallouts, monumentCalloutLayoutForToken, nearestMonumentPrefab, monumentCalloutWorldPosition, shouldShowMonumentCallouts } from './map-callouts.js?v=launch-anchors-r61';
import { measureRoute } from './map-measurement.js';
import { originalMonumentAnchors, originalAnchorWorldPosition } from './monument-anchors.js';
import { OCEAN_PADDING_GRIDS, RUST_GRID_SIZE, expandedMapGeometry, gridLabelWorldPosition, mapViewportRects, mapOceanColor } from './map-viewport.js?v=server-background-r53';
import { CHINOOK_MARKER_LABEL, CARGO_MARKER_LABEL, LOCKED_CRATE_MARKER_LABEL, PATROL_HELI_MARKER_LABEL, drawMapEventMarker, drawTrainTunnelMarker, loadMapEventIcons } from './map-event-icons.js?v=cached-train-r45';
import { createMarkerSmoother } from './map-marker-motion.js';
import { createMapImageLOD } from './map-image-lod.js';
import { calloutSiteKey, sameCallout, findCalloutOverride } from './callout-identity.js';
const GRID = RUST_GRID_SIZE;
const colLabel = (i) => { let s = ''; i = Math.floor(i); do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0); return s; };
export const gridOf = (x, y, size) => (x < 0 || y < 0 || x > size || y > size) ? '–' : colLabel(x / GRID) + Math.floor((size - y) / GRID);
const ICON = { explosion: '💥' };
const DEV_ICON = { switch: '💡', alarm: '🚨', storage: '🗄️' };
const hue = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
export const PALETTES = {
  fire: [[0, '#1d2bff'], [0.25, '#00d5ff'], [0.5, '#6bff3a'], [0.75, '#ffe600'], [1, '#ff2a00']],
  ice: [[0, '#0b1d3a'], [0.5, '#2f8fff'], [1, '#e8fbff']],
  green: [[0, '#0b3a14'], [0.5, '#3fcf4a'], [1, '#f4ff7a']],
};
const HS = 1024;

export function createMap(canvas, S, cb) {
  const ctx = canvas.getContext('2d');
  loadMapEventIcons().then(() => { dirty = true; });
  if (document.fonts?.load) {
    Promise.all([document.fonts.load('700 11px "Roboto Condensed"'), document.fonts.load('400 12px "Permanent Marker"')])
      .then(() => { dirty = true; }).catch(() => {});
  }
  const layers = load('orp.layers', { grid: true, monuments: true, callouts: true, referenceCallouts: false, players: true, names: true, events: true, devices: true, notes: true, bases: true, deaths: true });
  delete layers.shops;
  const heat = load('orp.heat', { on: false, res: ['ores'], intensity: 1.5, opacity: 0.7, palette: 'fire' });
  for (const key of ['cats', 'who', 'hours', 'radius']) delete heat[key];
  heat.res = farmingSelection(heat.res);
  let preference = 'auto'; try { preference = localStorage.getItem('orp.mapSource') || 'auto'; } catch {}
  const m = { layers, heat, mode: null, follow: null, mapSource: ['auto','rustplus','terrain'].includes(preference) ? preference : 'auto' };
  const candidates = new Map(); let terrainMetadata = null;
  const view = { k: 1, ox: 0, oy: 0 };
  let img = null, sourceMapImage = null, imgVer = -1, imageRequest = 0, imagePad = null, renderedMapDims = null, imagePriority = -1, dirty = true, hits = [], heatCanvas = null, heatTimer = null, fitK = 1;
  const markerSmoother = createMarkerSmoother(); let markerSnapshot = '', markerPositions = new Map();
  const mapImageLOD = createMapImageLOD(() => { dirty = true; });
  const disp = new Map();
  let calloutScope = null, calloutPositions = [], draggedCallout = null, calloutSaves = 0, calloutResetting = false;
  m.resetCallouts = async () => {
    if (!calloutScope) throw new Error('Wait for the current map to load.');
    if (draggedCallout || calloutSaves || calloutResetting) throw new Error('Wait until the callout adjustment has finished saving.');
    const scope = calloutScope;
    calloutResetting = true;
    try {
    const response = await fetch('/api/monument-callouts', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not reset callouts.');
    if (calloutScope === scope) { calloutPositions = []; m.editCallouts = false; dirty = true; }
    return result;
    } finally { calloutResetting = false; }
  };
  const sourceDims = () => ({ ...(renderedMapDims || { width: S.map?.width || 1, height: S.map?.height || 1, oceanMargin: S.map?.oceanMargin || 0 }), mapSize: Number(S.info?.mapSize) || 0 });
  const dims = () => {
    const source = sourceDims(), extra = imagePad || { width: source.width, height: source.height, oceanMargin: source.oceanMargin, padX: 0, padY: 0 };
    return { iw: extra.width, ih: extra.height, mgX: extra.oceanMarginX ?? extra.oceanMargin ?? 0, mgY: extra.oceanMarginY ?? extra.oceanMargin ?? 0, size: source.mapSize };
  };
  const rects = () => imagePad?.grid && imagePad?.view ? { grid: imagePad.grid, view: imagePad.view } : mapViewportRects({ width: dims().iw, height: dims().ih, oceanMargin: { x: dims().mgX, y: dims().mgY }, mapSize: dims().size }, OCEAN_PADDING_GRIDS);
  const gridRect = () => rects().grid;
  const viewRect = () => rects().view;
  const minZoom = () => { const r = viewRect(), { w, h } = size(); return Math.max(0.01, Math.min(w / r.w, h / r.h)); };
  const w2i = (x, y) => { const { iw, ih, mgX, mgY, size } = dims(); const sx = (iw - 2 * mgX) / size, sy = (ih - 2 * mgY) / size; return [mgX + x * sx, ih - mgY - y * sy]; };
  const i2w = (ix, iy) => { const { iw, ih, mgX, mgY, size } = dims(); const sx = (iw - 2 * mgX) / size, sy = (ih - 2 * mgY) / size; return [(ix - mgX) / sx, (ih - mgY - iy) / sy]; };
  const w2s = (x, y) => { const [ix, iy] = w2i(x, y); return [ix * view.k + view.ox, iy * view.k + view.oy]; };
  const s2w = (sx, sy) => i2w((sx - view.ox) / view.k, (sy - view.oy) / view.k);
  const worldScale = () => { const { iw, mgX, size } = dims(); return ((iw - 2 * mgX) / size) * view.k; }; // Pixel pro Welteinheit

  function extendOcean(source) {
    const base = sourceDims();
    if (base.mapSize < 1000 || base.mapSize > 6000) {
      imagePad = { width: base.width, height: base.height, oceanMargin: base.oceanMargin, padX: 0, padY: 0 };
      return source;
    }
    const viewport = size();
    imagePad = expandedMapGeometry(base, OCEAN_PADDING_GRIDS, viewport.h > 0 ? viewport.w / viewport.h : 1);
    // Ocean is a flat fill in the viewport. Keep the original image instead of
    // allocating a second 10K+ canvas whenever the viewport changes size.
    return source;
  }
  function useMapImage(source, dimensions = null) {
    const hadImage = !!img, wasFit = Math.abs(view.k - fitK) < 1e-6, viewport = size();
    const oldCenter = hadImage ? s2w(viewport.w / 2, viewport.h / 2) : null, oldScale = hadImage ? worldScale() : 0;
    renderedMapDims = dimensions && Number.isInteger(dimensions.width) && Number.isInteger(dimensions.height)
      ? { width: dimensions.width, height: dimensions.height, oceanMargin: 0, launchSite: dimensions.launchSite || null, monumentPrefabs: Array.isArray(dimensions.monumentPrefabs) ? dimensions.monumentPrefabs : [] } : null;
    sourceMapImage = source; img = extendOcean(source); mapImageLOD.set(source); fit();
    if (hadImage && !wasFit) { const d = dims(); view.k = Math.max(minZoom(), Math.min(20, oldScale * d.size / (d.iw - 2 * d.mgX))); center(...oldCenter); }
    dirty = true; loadHeat();
  }

  function resize() {
    const r = canvas.getBoundingClientRect(), d = devicePixelRatio || 1;
    canvas.width = Math.max(1, r.width * d); canvas.height = Math.max(1, r.height * d);
    ctx.setTransform(d, 0, 0, d, 0, 0); dirty = true;
    if (sourceMapImage) {
      const beforeFit = Math.abs(view.k - fitK) < 1e-6, centerBefore = beforeFit ? null : s2w(r.width / 2, r.height / 2);
      img = extendOcean(sourceMapImage);
      if (beforeFit) fit(); else center(centerBefore[0], centerBefore[1]);
    }
  }
  const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  function fit() {
    const r = viewRect(), { w, h } = size();
    view.k = fitK = minZoom(); view.ox = (w - r.w * view.k) / 2 - r.x * view.k; view.oy = (h - r.h * view.k) / 2 - r.y * view.k; dirty = true;
  }
  function center(x, y) { const [ix, iy] = w2i(x, y), { w, h } = size(); const ox = w / 2 - ix * view.k, oy = h / 2 - iy * view.k; if(Math.abs(ox-view.ox)<0.01&&Math.abs(oy-view.oy)<0.01)return; view.ox=ox;view.oy=oy;dirty=true; }

  function chooseMapSource() {
    const candidate = m.mapSource === 'rustplus' ? candidates.get(0) : m.mapSource === 'terrain' ? candidates.get(2) || candidates.get(0) : candidates.get(2) || candidates.get(1) || candidates.get(0);
    if (!candidate) return;
    if (sourceMapImage !== candidate.image) useMapImage(candidate.image, candidate.dimensions);
    const label = document.querySelector('#mapSource');
    if (label) label.textContent = candidate.name + (m.mapSource === 'terrain' && candidate.priority !== 2 ? ' · rendered unavailable' : '');
  }
  m.setMapSource = (mode) => { if (!['auto','rustplus','terrain'].includes(mode)) return; m.mapSource = mode; try { localStorage.setItem('orp.mapSource', mode); } catch {} chooseMapSource(); };
  function setImage() {
    const source = document.querySelector('#mapSource');
    if (!S.map) { if (imgVer !== -1) imageRequest++; mapImageLOD.clear(); candidates.clear(); terrainMetadata = null; imgVer = -1; img = null; sourceMapImage = null; imagePad = null; renderedMapDims = null; imagePriority = -1; dirty = true; if (source) source.textContent = 'No server map'; return; }
    const mapKey = `${S.status?.serverId}:${S.info?.seed}:${S.info?.mapSize || 0}:${S.map.version}:${S.resources?.meta?.uploaded || 0}`;
    if (imgVer === mapKey) return;
    mapImageLOD.clear(); candidates.clear(); terrainMetadata = null; img = null; sourceMapImage = null; imagePriority = -1; renderedMapDims = null; dirty = true;
    if (source) source.textContent = 'Loading server map…';
    imgVer = mapKey; const version = S.map.version, request = ++imageRequest;
    calloutScope = null; calloutPositions = []; draggedCallout = null;
    fetch('/api/monument-callouts').then((r) => r.ok ? r.json() : null).then((data) => {
      if (request !== imageRequest || !data) return;
      calloutScope = data.scope; calloutPositions = Array.isArray(data.positions) ? data.positions : []; dirty = true;
    }).catch(() => {});
    const install = (candidate, priority, dimensions, name) => {
      if (request !== imageRequest) return;
      if (dimensions) terrainMetadata = dimensions;
      candidates.set(priority, {image: candidate, priority, dimensions, name});
      chooseMapSource(); dirty = true;
    };
    const i = new Image();
    i.onload = () => install(i, 0, null, 'Map: Rust+');
    i.src = `/api/map?v=${version}`;
    // Resolve only the paired procedural server's seed/size; demo/custom maps stay on Rust+.
    fetch('/api/map-render').then((r) => r.ok ? r.json() : null).then((render) => {
      if (request !== imageRequest) return;
      if (render?.source !== 'rustmaps') return;
      if (render.seed !== S.info?.seed || render.size !== S.info?.mapSize) return;
      const replacement = new Image();
      replacement.onload = () => install(replacement, 1, null, 'Map: RustMaps');
      replacement.src = `/api/map-render/image?v=${version}`;
    }).catch(() => {});
    fetch('/api/map-terrain').then((r) => r.ok ? r.json() : null).then((terrain) => {
      if (request !== imageRequest || terrain?.source !== 'map-file' || String(terrain.seed) !== String(S.info?.seed) || Number(terrain.size) !== Number(S.info?.mapSize)) return;
      const replacement = new Image();
      replacement.onload = () => install(replacement, 2, { width: terrain.width, height: terrain.height, launchSite: terrain.launchSite, monumentPrefabs: terrain.monumentPrefabs }, 'Map: Server rendered');
      replacement.src = `${terrain.imageUrl}?v=${encodeURIComponent(mapKey)}`;
    }).catch(() => {});
  }

  // ---------- Heatmap ----------
  const resCache = new Map(); let resRaster = null, heatRequest = 0;
  const resourceScope = () => `${S.status?.serverId}:${S.info?.seed}:${S.info?.mapSize}:${S.map?.version}`;
  async function fetchRes(id) {
    const scope = resourceScope(), cacheKey = `${scope}:${id}`;
    if (resCache.has(cacheKey)) return resCache.get(cacheKey);
    const response = await fetch('/api/resources/' + encodeURIComponent(id));
    if (!response.ok) throw new Error('Farming data unavailable');
    const j = await response.json();
    if (!Number.isInteger(j.res) || j.res < 1 || j.res > 1024 || typeof j.data !== 'string' || j.data.length > 1500000) throw new Error('Invalid farming raster');
    const bin = atob(j.data), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    if (arr.length !== j.res * j.res || resourceScope() !== scope) throw new Error('Farming map changed');
    if (resCache.size >= 64) resCache.clear();
    const v = { res: j.res, arr }; resCache.set(cacheKey, v); return v;
  }
  m.clearResCache = () => { heatRequest++; resCache.clear(); resRaster = null; heatCanvas = null; dirty = true; };
  async function loadHeat() {
    const request = ++heatRequest, scope = resourceScope();
    if (!heat.on || !S.map) { heatCanvas = null; dirty = true; return; }
    resRaster = null; // statische Spawn-Gebiete aus der .map-Datei
    if (heat.res?.length) {
      try {
        const parts = await Promise.all(heat.res.map(fetchRes)), res = parts[0].res, out = new Uint8Array(res * res);
        if (request !== heatRequest || resourceScope() !== scope || !heat.on || parts.some((p) => p.res !== res)) return;
        for (const p of parts) for (let i = 0; i < out.length; i++) if (p.arr[i] > out[i]) out[i] = p.arr[i];
        resRaster = { res, arr: out };
      } catch { /* Ressource nicht (mehr) verfügbar */ }
    }
    if (request === heatRequest && resourceScope() === scope) renderHeat();
  }
  function renderHeat() {
    if (!heat.on || !resRaster) { heatCanvas = null; dirty = true; return; }
    const { iw, ih, mgX, mgY } = dims(), f = HS / iw;
    const g = document.createElement('canvas'); g.width = HS; g.height = Math.round(ih * f);
    const c = g.getContext('2d');
    if (resRaster) { // Raster (Süden = Zeile 0) auf den Karteninnenraum legen
      const rc = document.createElement('canvas'); rc.width = rc.height = resRaster.res;
      const rctx = rc.getContext('2d'), im = rctx.createImageData(rc.width, rc.height);
      for (let i = 0; i < resRaster.arr.length; i++) im.data[i * 4 + 3] = Math.min(255, resRaster.arr[i] * heat.intensity * 0.8);
      rctx.putImageData(im, 0, 0);
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.translate(mgX * f, (ih - mgY) * f); c.scale(1, -1); c.drawImage(rc, 0, 0, (iw - 2 * mgX) * f, (ih - 2 * mgY) * f); c.restore();
    }
    const lut = document.createElement('canvas'); lut.width = 256; lut.height = 1;
    const lc = lut.getContext('2d'), lg = lc.createLinearGradient(0, 0, 256, 0);
    for (const [p, col] of PALETTES[heat.palette] || PALETTES.fire) lg.addColorStop(p, col);
    lc.fillStyle = lg; lc.fillRect(0, 0, 256, 1);
    const pal = lc.getImageData(0, 0, 256, 1).data, id = c.getImageData(0, 0, g.width, g.height), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (!a) continue; d[i] = pal[a * 4]; d[i + 1] = pal[a * 4 + 1]; d[i + 2] = pal[a * 4 + 2]; d[i + 3] = Math.min(255, a * 1.1) * heat.opacity; }
    c.putImageData(id, 0, 0); heatCanvas = g; dirty = true;
  }
  const persistHeat = () => localStorage.setItem('orp.heat', JSON.stringify(heat));
  m.setHeat = (patch, refetch = false) => {
    Object.assign(heat, patch); heat.res = farmingSelection(heat.res); persistHeat();
    clearTimeout(heatTimer); heatTimer = setTimeout(refetch ? loadHeat : renderHeat, 150);
  };
  m.reloadHeat = loadHeat;
  m.setLayer = (k, v) => { layers[k] = v; localStorage.setItem('orp.layers', JSON.stringify(layers)); dirty = true; };

  // ---------- Zeichnen ----------
  function label(text, x, y, color = '#fff', size = 11) {
    ctx.font = `700 ${size}px "Roboto Condensed", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.88)'; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function monumentLabel(text, x, y) {
    ctx.save();
    ctx.font = '400 12px "Permanent Marker", cursive';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    ctx.fillStyle = '#050505'; ctx.fillText(String(text), x, y);
    ctx.restore();
  }
  function gridLabel(text, x, y) {
    ctx.save(); ctx.font = '500 10px "Roboto Condensed", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.lineWidth = 1.7; ctx.strokeStyle = 'rgba(232,235,218,.68)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = 'rgba(13,18,14,.94)'; ctx.fillText(text, x, y); ctx.restore();
  }
  function draw() {
    const { w, h } = size(); ctx.clearRect(0, 0, w, h); hits = [];
    if (!img) return;
    ctx.imageSmoothingQuality = 'low';
    const r = viewRect();
    ctx.fillStyle = mapOceanColor(renderedMapDims ? null : S.map?.background); ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(view.ox + r.x * view.k, view.oy + r.y * view.k, r.w * view.k, r.h * view.k); ctx.clip();
    const base = sourceDims();
    const ratio = canvas.width / Math.max(1, canvas.clientWidth);
    const background = mapImageLOD.select(base.width * view.k * ratio, base.height * view.k * ratio) || img;
    ctx.drawImage(background, view.ox + (imagePad?.padX || 0) * view.k, view.oy + (imagePad?.padY || 0) * view.k, base.width * view.k, base.height * view.k);
    if (heat.on && heatCanvas) ctx.drawImage(heatCanvas, view.ox, view.oy, dims().iw * view.k, dims().ih * view.k);
    ctx.restore();
    const { size: ws } = dims(), ws2 = worldScale(), cell = GRID * ws2;
    const sourceLeft = view.ox + (imagePad?.padX || 0) * view.k, sourceTop = view.oy + (imagePad?.padY || 0) * view.k;
    if (w/2 < sourceLeft || w/2 > sourceLeft + base.width*view.k || h/2 < sourceTop || h/2 > sourceTop + base.height*view.k) label('Outside Rust+ map coverage · terrain unavailable', w/2, h-24, '#fff', 12);
    if (layers.grid) {
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1; ctx.beginPath();
      const n = Math.ceil(ws / GRID), margin = 2 * GRID, [gx0] = w2s(-margin, 0), [gx1] = w2s(ws + margin, 0);
      const [, gy0] = w2s(0, ws + margin), [, gy1] = w2s(0, -margin);
      for (let i = -2; i <= n + 2; i++) {
        const sx = w2s(i * GRID, 0)[0], sy = w2s(0, ws - i * GRID)[1];
        ctx.moveTo(sx, gy0); ctx.lineTo(sx, gy1); ctx.moveTo(gx0, sy); ctx.lineTo(gx1, sy);
      }
      ctx.stroke();
      if (cell > 18) {
        const rows = Math.ceil(ws / GRID), cols = Math.ceil(ws / GRID);
        const [left, bottom] = s2w(0, h), [right, top] = s2w(w, 0);
        const colStart = Math.max(0, Math.floor(left / GRID)), colEnd = Math.min(cols - 1, Math.ceil(right / GRID));
        const rowStart = Math.max(0, Math.floor((ws - top) / GRID)), rowEnd = Math.min(rows - 1, Math.ceil((ws - bottom) / GRID));
        for (let row = rowStart; row <= rowEnd; row++) for (let col = colStart; col <= colEnd; col++) {
          const anchor = gridLabelWorldPosition(col, row, ws);
          if (!anchor) continue;
          const [sx, sy] = w2s(anchor.x, anchor.y);
          if (sx > -cell && sx < w + cell && sy > -cell && sy < h + cell) gridLabel(`${colLabel(col)}${row}`, sx, sy);
        }
      }
    }
    const launchSite = { ...findLaunchSite(S.map.monuments), ...terrainMetadata?.launchSite };
    const showLaunchCallouts = layers.monuments && layers.callouts !== false && S.status?.state === 'connected' && shouldShowLaunchSiteCallouts(view.k / Math.max(fitK, 0.0001));
    const showOtherCallouts = layers.monuments && layers.callouts !== false && layers.referenceCallouts === true && S.status?.state === 'connected' && shouldShowMonumentCallouts(view.k / Math.max(fitK, 0.0001));
    if (layers.monuments) for (const mo of S.map.monuments) {
      if (/^(?:Monument|DungeonBase)$/i.test(mo.token) && S.map.monuments.some((lab) => /underwater_lab/i.test(lab.token) && Math.hypot(lab.x - mo.x, lab.y - mo.y) <= 120)) continue;
      const [x, y] = w2s(mo.x, mo.y); if (x < -50 || y < -20 || x > w + 50 || y > h + 20) continue;
      const trainTunnel = /^train_tunnel(?:_link)?_display_name$/i.test(mo.token);
      if (trainTunnel) drawTrainTunnelMarker(ctx, x, y);
      else { ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 2, 4, 4); }
      const name = monumentLabelForToken(mo.token);
      if (ws2 > 0.12 && !trainTunnel && !(showLaunchCallouts && layers.callouts !== false && isLaunchSiteToken(mo.token)) && !(showOtherCallouts && monumentCalloutLayoutForToken(mo.token))) {
        monumentLabel(name, x, y - 6);
        ctx.save(); ctx.font = '400 12px "Permanent Marker", cursive';
        hits.push({ x, y: y - 12, r: Math.max(13, ctx.measureText(name).width / 2 + 6), monumentToken: mo.token });
        ctx.restore();
      }
      const dock = S.cargoDock?.active?.token === mo.token ? S.cargoDock.active : null;
      if (dock) {
        const left = Math.max(0, 10 * 60_000 - (Date.now() - dock.arrivedAt));
        const clock = `${String(Math.floor(left / 60_000)).padStart(2, '0')}:${String(Math.floor(left % 60_000 / 1000)).padStart(2, '0')}`;
        label(`Est. harbor stay · ${clock}`, x, y + 15, left ? '#9be69b' : '#ffb340', 10);
      }
      const rigTimer = S.oilRigTimers?.timers?.[mo.token];
      if (rigTimer) {
        const left = Math.max(0, 15 * 60_000 - (Date.now() - rigTimer.startedAt));
        const clock = `${String(Math.floor(left / 60_000)).padStart(2, '0')}:${String(Math.floor(left % 60_000 / 1000)).padStart(2, '0')}`;
        label(`Est. crate unlock · ${clock}`, x, y + (dock ? 28 : 15), left ? '#9be69b' : '#ffb340', 10);
      }
      hits.push({ x, y, t: `${monumentLabelForToken(mo.token)}${dock ? `\nEstimated harbor countdown: ${Math.ceil(Math.max(0, 10 * 60_000 - (Date.now() - dock.arrivedAt)) / 1000)} seconds` : ''}${rigTimer ? `\nEstimated crate countdown (CH-47 proximity, no hack-state data): ${Math.ceil(Math.max(0, 15 * 60_000 - (Date.now() - rigTimer.startedAt)) / 1000)} seconds` : ''}` });
    }
    if (showLaunchCallouts && layers.callouts !== false) drawLaunchSiteCallouts(launchSite, ws2);
    if (showLaunchCallouts && layers.callouts !== false) for (const site of S.map.monuments) {
      const original = originalMonumentAnchors(site, terrainMetadata?.monumentPrefabs);
      if (original) drawCalloutLabels(site, original.points, (point) => originalAnchorWorldPosition(original.prefab, point), ws2);
    }
    if (showOtherCallouts) for (const site of S.map.monuments) {
      const entry = monumentCalloutLayoutForToken(site.token);
      if (!entry) continue;
      const [sx, sy] = w2s(site.x, site.y), radius = entry.width * ws2;
      if (sx < -radius || sy < -radius || sx > w + radius || sy > h + radius) continue;
      const prefab = nearestMonumentPrefab(site, terrainMetadata?.monumentPrefabs);
      const original = layers.callouts !== false ? originalMonumentAnchors(site, terrainMetadata?.monumentPrefabs) : null;
      const referencePoints = referenceCalloutsForLayout(entry, original);
      drawCalloutLabels(site, referencePoints, (callout) => monumentCalloutWorldPosition(site, entry, callout, prefab?.rotation ?? 0), ws2);
    }
    if (layers.notes) for (const n of S.notes || []) { const [x, y] = w2s(n.x, n.y); ctx.font = '16px serif'; ctx.textAlign = 'center'; ctx.fillText('📌', x, y); if (n.text) label(n.text, x, y + 14, n.color, 10); hits.push({ x, y, t: `${n.text}\n(by ${n.by})`, note: n.id }); }
    if (layers.bases) for (const b of S.bases || []) { if (baseMapMismatch(b, S.info)) continue; const [x, y] = w2s(b.x, b.y); ctx.font = '19px serif'; ctx.textAlign = 'center'; ctx.fillText('🏠', x, y + 6); label(b.name, x, y - 12, '#fff', 10); hits.push({ x, y, t: `${b.name}\n${gridOf(b.x, b.y, b.mapSize)} · ${b.screenshots?.length || 0} screenshots`, base: b.id }); }
    if (layers.devices) for (const d of S.devices || []) { if (d.x == null) continue; const [x, y] = w2s(d.x, d.y); ctx.font = '15px serif'; ctx.textAlign = 'center'; ctx.globalAlpha = d.type === 'switch' && !d.value ? 0.55 : 1; ctx.fillText(DEV_ICON[d.type] || '⚙️', x, y + 5); ctx.globalAlpha = 1; hits.push({ x, y, t: `${d.name}${d.type === 'switch' ? ' – ' + (d.value ? 'on' : 'off') : ''}` }); }
    if (layers.deaths) for (const d of (S.deaths || []).slice(0, 10)) { const [x, y] = w2s(d.x, d.y); ctx.font = '13px serif'; ctx.textAlign = 'center'; ctx.globalAlpha = 0.8; ctx.fillText('☠️', x, y + 4); ctx.globalAlpha = 1; hits.push({ x, y, t: `${d.name} † (${d.grid})` }); }
    if (layers.events) for (const mk of S.markers || []) {
      const smooth = markerPositions.get(String(mk.id));
      const [x, y] = w2s(smooth?.x ?? mk.x, smooth?.y ?? mk.y);
      if (mk.type === 'radius') { ctx.beginPath(); ctx.arc(x, y, Math.max(3, mk.radius * ws2), 0, 7); ctx.fillStyle = 'rgba(255,60,40,.12)'; ctx.fill(); continue; }
      const eventIcon = drawMapEventMarker(ctx, mk.type, x, y, mk.type === 'crate' ? 32 : 38);
      if (!eventIcon) { ctx.font = '20px serif'; ctx.textAlign = 'center'; ctx.fillText(ICON[mk.type] || '❔', x, y + 7); }
      if (mk.type === 'ch47') label('CH-47', x, y + 25, '#d9f5ff', 10);
      const eventName = mk.type === 'cargo' ? CARGO_MARKER_LABEL : mk.type === 'crate' ? LOCKED_CRATE_MARKER_LABEL : mk.type === 'heli' ? PATROL_HELI_MARKER_LABEL : mk.type === 'ch47' ? CHINOOK_MARKER_LABEL : mk.type.toUpperCase();
      hits.push({ x, y, t: `${eventName}  ${mk.grid}` });
    }
    if (layers.players) for (const p of S.team.members) {
      if (!p.isOnline) continue;
      const q = disp.get(p.steamId) || p; const [x, y] = w2s(q.x, q.y);
      if (!p.isAlive) { ctx.font = '16px serif'; ctx.textAlign = 'center'; ctx.fillText('☠️', x, y + 5); }
      else { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = `hsl(${hue(p.steamId)} 80% 55%)`; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = m.follow === p.steamId ? '#fff' : '#000'; ctx.stroke(); }
      const hasHeading = Number.isFinite(p.heading) && Date.now() - p.headingAt < 15000;
      const travel = !hasHeading && Number.isFinite(p.travelHeading) && Date.now() - p.positionAt < 15000;
      if (p.isAlive && (hasHeading || travel)) {
        const angle = (hasHeading ? p.heading : p.travelHeading) * Math.PI / 180;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(-3.5, 3.5);
        ctx.lineTo(0, 2);
        ctx.lineTo(3.5, 3.5);
        ctx.closePath();
        ctx.strokeStyle = '#102030';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.restore();
      }
      if (layers.names) label(p.name + (p.afk ? ' 💤' : ''), x, y - 11);
      hits.push({ x, y, t: `${p.name}\n${p.grid}${p.afk ? ' · AFK' : travel ? ' · Estimated travel direction' : ''}${p.isAlive ? '' : ' · dead'}` });
    }
    if (m.measurement) {
      const { from, to } = m.measurement, route = measureRoute(from, to);
      if (route) {
        const [ax, ay] = w2s(from.x, from.y), [bx, by] = w2s(to.x, to.y);
        ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
        for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = '#4bcaff'; ctx.fill(); ctx.stroke(); }
        label(`${Math.round(route.distance)} m · ${Math.round(route.bearing)}°`, (ax + bx) / 2, (ay + by) / 2 - 10); ctx.restore();
      }
    }
  }

  function drawLaunchSiteCallouts(site, ws2) {
    if (!site) return;
    drawCalloutLabels(site, LAUNCH_SITE_CALLOUTS, (callout) => launchSiteCalloutWorldPosition(site, callout), ws2);
  }
  function drawCalloutLabels(site, callouts, locate, ws2) {
    const fontSize = Math.max(10, Math.min(24, 15 * ws2));
    ctx.save();
    ctx.font = `800 ${fontSize}px "Roboto Condensed", Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, fontSize * .24); ctx.strokeStyle = 'rgba(0,0,0,.96)'; ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = Math.max(1, fontSize * .18);
    for (const callout of callouts) {
      const calloutKey = callout.key || callout.text;
      const override = findCalloutOverride(calloutPositions, site, calloutKey, S.map.monuments);
      const world = override || locate(callout);
      if (!world) continue;
      const [x, y] = w2s(world.x, world.y);
      if (x < -130 || y < -60 || x > canvas.clientWidth + 130 || y > canvas.clientHeight + 60) continue;
      const lines = callout.text.split('\n').flatMap((line) => line.length > 20 ? line.replace(/(.{8,20})\s/g, '$1\n').split('\n') : [line]);
      const step = fontSize * 1.08;
      const firstY = y - (lines.length - 1) * step / 2;
      lines.forEach((line, index) => {
        const lineY = firstY + index * step; ctx.strokeText(line, x, lineY); ctx.fillText(line, x, lineY);
        const placement = override ? 'Manually calibrated' : callout.sourceObject ? 'Original game object: ' + callout.sourceObject : 'Reference placement';
        hits.push({ x, y: lineY, t: callout.text.replaceAll('\n', ' ') + '\n' + placement, r: Math.max(12, ctx.measureText(line).width / 2 + 6), monumentToken: site.token, calloutLabel: calloutKey, siteKey: calloutSiteKey(site) });
      });
    }
    ctx.restore();
  }

  function tick() {
    let moving = false;
    const motionMarkers = (S.markers || []).filter((marker) => ['cargo', 'heli', 'ch47'].includes(marker.type));
    const snapshot = motionMarkers.map((marker) => `${marker.type}:${marker.id}:${marker.x}:${marker.y}`).join('|');
    if (snapshot !== markerSnapshot) { markerSnapshot = snapshot; markerSmoother.update(motionMarkers, Date.now()); }
    const markerFrame = markerSmoother.frame(Date.now()); markerPositions = markerFrame.positions; moving ||= markerFrame.moving;
    for (const p of S.team?.members || []) {
      const q = disp.get(p.steamId);
      if (!q) { disp.set(p.steamId, { x: p.x, y: p.y }); continue; }
      const dx = p.x - q.x, dy = p.y - q.y;
      if (Math.hypot(dx, dy) > 1) { q.x += dx * 0.12; q.y += dy * 0.12; moving = true; } else { q.x = p.x; q.y = p.y; }
      if (m.follow === p.steamId) { center(q.x, q.y); }
    }
    if (moving || dirty) { setImage(); draw(); dirty = false; }
    requestAnimationFrame(tick);
  }

  // ---------- Eingaben ----------
  const ptrs = new Map(); let down = null, pinch = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); down = { x: e.offsetX, y: e.offsetY, t: Date.now(), moved: false };
    if (m.editCallouts && !calloutResetting && calloutScope && ptrs.size === 1) {
      const hit = [...hits].reverse().find((p) => p.calloutLabel && p.monumentToken && Math.hypot(p.x - e.offsetX, p.y - e.offsetY) <= Math.min(45, p.r));
      if (hit) {
        const target = { token: hit.monumentToken, label: hit.calloutLabel, siteKey: hit.siteKey };
        const previous = calloutPositions.find((p) => sameCallout(p, target));
        draggedCallout = { ...target, previous: previous ? { ...previous } : null };
      }
    }
    if (ptrs.size === 2) { pinch = null; draggedCallout = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId);
    if (!prev) { hover(e); return; }
    ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (draggedCallout && ptrs.size === 1) {
      const [x, y] = s2w(e.offsetX, e.offsetY);
      const position = { token: draggedCallout.token, label: draggedCallout.label, siteKey: draggedCallout.siteKey, x, y };
      calloutPositions = calloutPositions.filter((p) => !sameCallout(p, position)); calloutPositions.push(position);
      down.moved = true; dirty = true; return;
    }
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      if (pinch) zoomAt(cx, cy, dist / pinch); pinch = dist; if (down) down.moved = true; return;
    }
    const dx = e.offsetX - prev[0], dy = e.offsetY - prev[1];
    if (Math.hypot(e.offsetX - down.x, e.offsetY - down.y) > 4) { down.moved = true; m.follow = null; cb.onFollow?.(null); }
    if (down.moved) { view.ox += dx; view.oy += dy; dirty = true; }
  });
  canvas.addEventListener('pointerup', (e) => {
    ptrs.delete(e.pointerId); pinch = null;
    if (draggedCallout) {
      const moved = draggedCallout; draggedCallout = null;
      const position = calloutPositions.find((p) => sameCallout(p, moved));
      if (down?.moved && position) {
        const scopeAtSave = calloutScope; calloutSaves++;
        fetch('/api/monument-callouts', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope: calloutScope, ...position }) })
          .then(async (r) => { if (!r.ok) throw new Error((await r.json()).error || 'Could not save the callout.'); if (scopeAtSave === calloutScope) cb.onCalloutSaved?.(); })
          .catch((error) => { if (scopeAtSave !== calloutScope) return; calloutPositions = calloutPositions.filter((p) => !sameCallout(p, moved)); if (moved.previous) calloutPositions.push(moved.previous); dirty = true; cb.onCalloutError?.(error); })
          .finally(() => { calloutSaves--; });
      }
      down = null; return;
    }
    if (down && !down.moved && Date.now() - down.t < 500 && ptrs.size === 0) {
      const [x, y] = s2w(e.offsetX, e.offsetY);
      const hit = [...hits].reverse().find((item) => item.monumentToken && Math.hypot(item.x - e.offsetX, item.y - e.offsetY) <= (item.r || 14));
      cb.onClick?.(x, y, hit || null);
    }
    if (ptrs.size === 0) down = null;
  });
  canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); if (draggedCallout) { const moved = draggedCallout; calloutPositions = calloutPositions.filter((p) => !sameCallout(p, moved)); if (moved.previous) calloutPositions.push(moved.previous); draggedCallout = null; dirty = true; } down = null; pinch = null; });
  function zoomAt(sx, sy, f) { const k = Math.min(20, Math.max(minZoom(), view.k * f)); f = k / view.k; view.ox = sx - (sx - view.ox) * f; view.oy = sy - (sy - view.oy) * f; view.k = k; dirty = true; }
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); const hit = hits.find((t) => (t.note || t.base) && Math.hypot(t.x - e.offsetX, t.y - e.offsetY) < 14); if (hit?.note) cb.onNoteDelete?.(hit.note); else if (hit?.base) cb.onBaseDelete?.(hit.base); });
  function hover(e) {
    if (!S.info) return;
    const [wx, wy] = s2w(e.offsetX, e.offsetY); cb.onCursor?.(gridOf(wx, wy, S.info.mapSize));
    let best = null, bd = 14;
    for (const t of hits) { const d = Math.hypot(t.x - e.offsetX, t.y - e.offsetY); if (d < bd) { bd = d; best = t; } }
    cb.onTip?.(best, e.offsetX, e.offsetY);
  }
  canvas.addEventListener('pointerleave', () => { cb.onTip?.(null); cb.onCursor?.(null); });

  new ResizeObserver(() => {
    const before = size(); resize(); if (!img) return;
    const after = size();
    if (Math.abs(view.k - fitK) < 1e-6) fit();
    else { view.ox += (after.w - before.w) / 2; view.oy += (after.h - before.h) / 2; dirty = true; }
  }).observe(canvas);
  resize(); requestAnimationFrame(tick);
  setInterval(() => { if (heat.on) loadHeat(); }, 30000);

  Object.assign(m, { zoomBy: (f) => { const { w, h } = size(); zoomAt(w / 2, h / 2, f); }, fit, center, setMeasurement: (value) => { m.measurement = value; dirty = true; }, invalidate: () => { dirty = true; }, ready: () => !!img, pos: (id) => disp.get(id) });
  return m;
}
