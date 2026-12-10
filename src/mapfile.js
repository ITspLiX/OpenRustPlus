// Liest Rust-.map-Dateien (LZ4-legacy + Protobuf) und berechnet daraus Ressourcen-/Tier-Heatmaps
// anhand der Spawn-Filterregeln des Spiels. Algorithmus & Regeldaten: rust-map-parser (MIT), siehe THIRD_PARTY_NOTICES.md
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { env } from './config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RULES = JSON.parse(fs.readFileSync(path.join(HERE, 'data', 'spawn-rules.json'), 'utf8'));
const MAX_OUT = 1024 * 1024 * 1024, MAX_CHUNK = 16 * 1024 * 1024, MAX_CHUNKS = 4096;
export const RES = 256;
const LAUNCH_SITE_PREFAB_ID = 1073114437;

export const CAT_LABELS = {
  ores: 'Erz-Nodes', wood: 'Holz (Bäume)', logs: 'Baumstämme', hemp: 'Hanf', mushroom: 'Pilze', berries: 'Beeren', corn: 'Mais', potato: 'Kartoffeln',
  pumpkin: 'Kürbisse', wheat: 'Weizen', flowers: 'Blumen', bear: 'Bären', boar: 'Wildschweine', chicken: 'Hühner', stag: 'Hirsche', wolf: 'Wölfe',
  tiger: 'Tiger', snake: 'Schlangen', crocodile: 'Krokodile', horse: 'Pferde', junkpiles: 'Schrotthaufen', rowboat: 'Ruderboote',
  modularcar: 'Modulare Autos', hab: 'Heißluftballons', pedalbike: 'Fahrräder',
};

class MapError extends Error {}

function lz4Block(src, s, end, dst) {
  let d = 0;
  while (s < end) {
    const token = src[s++]; let lit = token >> 4;
    if (lit === 15) { let b; do { b = src[s++]; lit += b; } while (b === 255 && s < end); }
    if (s + lit > end || d + lit > dst.length) throw new MapError('LZ4-Block beschädigt');
    src.copy(dst, d, s, s + lit); s += lit; d += lit;
    if (s >= end) break;
    const off = src[s] | (src[s + 1] << 8); s += 2;
    let ml = token & 15; if (ml === 15) { let b; do { b = src[s++]; ml += b; } while (b === 255 && s < end); }
    ml += 4;
    if (off === 0 || off > d || d + ml > dst.length) throw new MapError('LZ4-Block beschädigt');
    for (let i = 0, f = d - off; i < ml; i++) dst[d++] = dst[f++];
  }
  if (d !== dst.length) throw new MapError('LZ4-Block hat falsche Länge');
}

function legacyLz4(buf, pos) {
  const chunks = []; let total = 0, n = 0;
  const varint = () => { let r = 0, sh = 0; for (let i = 0; i < 5; i++) { if (pos >= buf.length) throw new MapError('Datei abgeschnitten'); const b = buf[pos++]; r += (b & 0x7f) * 2 ** sh; if (!(b & 0x80)) return r; sh += 7; } throw new MapError('Ungültiger Header'); };
  while (pos < buf.length) {
    if (++n > MAX_CHUNKS) throw new MapError('Zu viele Chunks');
    const flags = varint(), orig = varint();
    if (orig > MAX_CHUNK || total + orig > MAX_OUT) throw new MapError('Chunk zu groß');
    if (flags >> 2) throw new MapError('Nicht unterstütztes Chunk-Format');
    const comp = flags & 1 ? varint() : orig;
    if (comp > orig || pos + comp > buf.length) throw new MapError('Chunk ungültig');
    const out = Buffer.allocUnsafe(orig);
    if (flags & 1) lz4Block(buf, pos, pos + comp, out); else buf.copy(out, 0, pos, pos + comp);
    pos += comp; total += orig; chunks.push(out);
  }
  return Buffer.concat(chunks, total);
}

function* fields(b) {
  let o = 0;
  const varint = () => { let r = 0, sh = 0; for (let i = 0; i < 10; i++) { if (o >= b.length) throw new MapError('Protobuf abgeschnitten'); const x = b[o++]; r += (x & 0x7f) * 2 ** sh; if (!(x & 0x80)) return r; sh += 7; } throw new MapError('Ungültiger Varint'); };
  while (o < b.length) {
    const tag = varint(), num = Math.floor(tag / 8), wire = tag & 7;
    if (!num) throw new MapError('Ungültiges Protobuf-Feld');
    if (wire === 0) yield [num, wire, varint()];
    else if (wire === 2) { const len = varint(); if (o + len > b.length) throw new MapError('Protobuf abgeschnitten'); yield [num, wire, b.subarray(o, o + len)]; o += len; }
    else if (wire === 1) { const value = b.readDoubleLE(o); o += 8; yield [num, wire, value]; }
    else if (wire === 5) { const value = b.readFloatLE(o); o += 4; yield [num, wire, value]; }
    else throw new MapError('Unbekannter Wire-Typ');
  }
}

export function parseMap(file) {
  if (file.length < 20) throw new MapError('Datei zu kurz – keine Rust-Map');
  const version = file.readUInt32LE(0);
  if (version < 1 || version > 100) throw new MapError('Unbekannte Map-Version');
  const pb = legacyLz4(file, 12);
  const world = { version, size: 0, layers: {}, prefabs: 0, paths: [], launchSite: null, monumentPrefabs: [] };
  for (const [num, wire, val] of fields(pb)) {
    if (num === 1 && wire === 0) world.size = val;
    else if (num === 3 && wire === 2) {
      world.prefabs++;
      let category = '', id = 0, transform = [];
      for (const [field, prefabWire, value] of fields(val)) {
        if (field === 1 && prefabWire === 2) category = value.toString('utf8');
        else if (field === 2 && prefabWire === 0) id = value;
        else if ([3, 4].includes(field) && prefabWire === 2) transform[field] = value;
      }
      if (category.toLowerCase() === 'monument' && transform[3]) {
        const vector = (buffer) => {
          const point = { x: 0, y: 0, z: 0 };
          for (const [axis, pointWire, coordinate] of fields(buffer)) if (pointWire === 5 && axis >= 1 && axis <= 3) point[['x', 'y', 'z'][axis - 1]] = coordinate;
          return point;
        };
        const position = vector(transform[3]), rotation = transform[4] ? vector(transform[4]) : { x: 0, y: 0, z: 0 };
        const prefab = { id, worldX: position.x, worldZ: position.z, rotation: rotation.y };
        if ([position.x, position.z, rotation.y].every(Number.isFinite) && world.monumentPrefabs.length < 4096) world.monumentPrefabs.push(prefab);
        if (id === LAUNCH_SITE_PREFAB_ID) world.launchSite = { ...prefab, token: 'launch_site_1_display_name' };
      }
    }
    else if (num === 4 && wire === 2) {
      let name = '', width = 8; const nodes = [];
      for (const [field, pathWire, pathValue] of fields(val)) {
        if (field === 1 && pathWire === 2) name = pathValue.toString('utf8');
        else if (field === 5 && pathWire === 5) width = pathValue;
        else if (field === 15 && pathWire === 2) {
          const point = { x: 0, z: 0 };
          for (const [axis, pointWire, coordinate] of fields(pathValue)) {
            if (pointWire === 5 && axis === 1) point.x = coordinate;
            else if (pointWire === 5 && axis === 3) point.z = coordinate;
          }
          if (Number.isFinite(point.x) && Number.isFinite(point.z)) nodes.push(point);
        }
      }
      if (name && nodes.length > 1) world.paths.push({ name, width: Number.isFinite(width) && width > 0 ? width : 8, nodes });
    }
    else if (num === 2 && wire === 2) {
      let name = '', data = null;
      for (const [n, w, v] of fields(val)) { if (n === 1 && w === 2) name = v.toString('utf8').toLowerCase(); else if (n === 2 && w === 2) data = v; }
      if (name && data) world.layers[name] = data;
    }
  }
  if (!world.size || !world.layers.topology || !world.layers.splat || !world.layers.biome) throw new MapError('Map enthält nicht alle benötigten Ebenen (topology, splat, biome)');
  world.monumentPrefabs = world.monumentPrefabs.map(({ id, worldX, worldZ, rotation }) => ({ id, x: worldX + world.size / 2, y: worldZ + world.size / 2, rotation }));
  if (world.launchSite) world.launchSite = { x: world.launchSite.worldX + world.size / 2, y: world.launchSite.worldZ + world.size / 2, rotation: world.launchSite.rotation };
  return world;
}

const u32 = (b) => { const c = Buffer.from(b); return new Uint32Array(c.buffer, c.byteOffset, c.length >> 2); };

export function computeResources(world, res = RES) {
  if (!Number.isInteger(res) || res < 1 || res > 1024) throw new MapError('Invalid farming raster resolution');
  if (!world.layers.topology.length || world.layers.topology.length % 4) throw new MapError('Invalid topology layer length');
  const topo = u32(world.layers.topology), tres = Math.round(Math.sqrt(topo.length));
  if (tres * tres !== topo.length) throw new MapError('Topology-Ebene ist nicht quadratisch');
  const tex = world.layers.alpha ? Math.round(Math.sqrt(world.layers.alpha.length)) : tres;
  const splat = world.layers.splat, biome = world.layers.biome, px = tex * tex;
  if (splat.length % px || biome.length % px) throw new MapError('Splat/Biome passen nicht zur Auflösung');
  const sCh = splat.length / px, bCh = biome.length / px;
  if (sCh < 1 || bCh < 1 || sCh > 8 || bCh > 5 || tex * tex !== (world.layers.alpha?.length ?? tres * tres)) throw new MapError('Unerwartete Kanalanzahl');

  const idx = new Int32Array(res); for (let i = 0; i < res; i++) idx[i] = Math.min(Math.floor(((i + 0.5) / res) * tres), tres - 1);
  const T = new Uint32Array(res * res), B = new Uint8Array(res * res);
  for (let z = 0; z < res; z++) for (let x = 0; x < res; x++) {
    const sidx = idx[z] * tres + idx[x]; T[z * res + x] = topo[sidx];
    const bx = Math.min(Math.floor(((x + 0.5) / res) * tex), tex - 1), bz = Math.min(Math.floor(((z + 0.5) / res) * tex), tex - 1);
    const bidx = bz * tex + bx;
    let best = bCh - 1, bv = -1; // >=: bei Gleichstand gewinnt der letzte Kanal
    for (let c = bCh - 1; c >= 0; c--) { const v = biome[c * px + bidx]; if (v > bv) { bv = v; best = c; } }
    B[z * res + x] = best;
  }
  const pos = new Float64Array(res), x0 = new Int32Array(res), x1 = new Int32Array(res), t = new Float64Array(res);
  for (let i = 0; i < res; i++) { pos[i] = ((i + 0.5) / res) * (tex - 1); x0[i] = Math.floor(pos[i]); x1[i] = Math.min(x0[i] + 1, tex - 1); t[i] = pos[i] - x0[i]; }
  const chCache = new Map(), maskCache = new Map(), evalCache = new Map();
  const channel = (c) => {
    if (chCache.has(c)) return chCache.get(c);
    const g = (z, x) => splat[c * px + z * tex + x], out = new Float32Array(res * res);
    for (let z = 0; z < res; z++) for (let x = 0; x < res; x++) {
      const a = g(x0[z], x0[x]), b = g(x0[z], x1[x]), cc = g(x1[z], x0[x]), d = g(x1[z], x1[x]);
      out[z * res + x] = (((a * (1 - t[x]) + b * t[x]) * (1 - t[z])) + ((cc * (1 - t[x]) + d * t[x]) * t[z])) / 255;
    }
    chCache.set(c, out); return out;
  };
  const splatFactor = (mask) => {
    if (maskCache.has(mask)) return maskCache.get(mask);
    const v = new Float32Array(res * res);
    for (let c = 0; c < sCh; c++) if (mask & (1 << c)) { const ch = channel(c); for (let i = 0; i < v.length; i++) v[i] += ch[i]; }
    for (let i = 0; i < v.length; i++) v[i] = Math.min(1, Math.max(0, v[i]));
    maskCache.set(mask, v); return v;
  };
  const evaluate = (r) => {
    const key = [r.topology_any, r.topology_all, r.topology_not, r.biome_mask, r.splat_mask, r.filter_cutoff].join();
    if (evalCache.has(key)) return evalCache.get(key);
    const any = r.topology_any >>> 0, all = r.topology_all >>> 0, not = r.topology_not >>> 0;
    const f = new Float32Array(res * res).fill(1);
    for (let i = 0; i < f.length; i++) {
      const tv = T[i];
      if (any !== 0xffffffff && (tv & any) === 0) f[i] = 0;
      if (all !== 0xffffffff && ((tv & all) >>> 0) !== all) f[i] = 0;
      if (not && (tv & not) !== 0) f[i] = 0;
      if (r.biome_mask !== -1 && !((r.biome_mask >> B[i]) & 1)) f[i] = 0;
    }
    if (r.splat_mask !== -1) { const s = splatFactor(r.splat_mask); for (let i = 0; i < f.length; i++) f[i] *= s[i]; }
    const out = new Uint8Array(res * res);
    for (let i = 0; i < f.length; i++) out[i] = f[i] > r.filter_cutoff ? Math.floor(f[i] * 255) : 0;
    evalCache.set(key, out); return out;
  };
  const cats = {};
  for (const [cat, paths] of Object.entries(RULES.categories)) {
    const m = new Uint8Array(res * res);
    for (const p of paths) { const e = evaluate(RULES.rules[p]); for (let i = 0; i < m.length; i++) if (e[i] > m[i]) m[i] = e[i]; }
    if (m.some((v) => v)) cats[cat] = m;
  }
  return { res, size: world.size, cats };
}

// ---------- Ablage ----------
const file = (key) => path.join(env.dataDir, `resources-${key.replace(/[^\w.-]/g, '_')}.json.gz`);
export function saveResources(key, r, meta) {
  const o = { res: r.res, size: r.size, meta, cats: Object.fromEntries(Object.entries(r.cats).map(([k, v]) => [k, Buffer.from(v).toString('base64')])) };
  fs.writeFileSync(file(key), zlib.gzipSync(JSON.stringify(o)));
}
export function loadResources(key) { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(file(key)))); } catch { return null; } }
export function deleteResources(key) { fs.rmSync(file(key), { force: true }); }
