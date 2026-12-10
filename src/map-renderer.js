import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { env } from './config.js';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const BIOME = [[183, 150, 91], [112, 137, 67], [128, 130, 96], [195, 205, 205], [83, 117, 57]];
// Rust splat channels are Dirt, Snow, Sand, Rock, Grass, Forest, Stones, Gravel.
// The previous palette was shifted: Snow/Grass/Sand received green/tan colors.
const SPLAT = [[130, 108, 75], [215, 225, 228], [200, 178, 105], [115, 105, 98], [95, 135, 65], [55, 90, 45], [150, 140, 130], [125, 118, 108]];
const HALF = new Float32Array(65536);
for (let i = 0; i < HALF.length; i++) {
  const sign = i & 0x8000 ? -1 : 1, exponent = (i >>> 10) & 0x1f, fraction = i & 0x3ff;
  HALF[i] = exponent === 0 ? sign * 2 ** -14 * (fraction / 1024) : exponent === 31 ? (fraction ? NaN : sign * Infinity) : sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; }
function crc32(buffer) { let c = 0xffffffff; for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function pngChunk(type, data) {
  const name = Buffer.from(type), output = Buffer.allocUnsafe(12 + data.length);
  output.writeUInt32BE(data.length, 0); name.copy(output, 4); data.copy(output, 8); output.writeUInt32BE(crc32(output.subarray(4, 8 + data.length)), 8 + data.length);
  return output;
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Render a north-up, readable high-resolution terrain map from Rust's terrain layers. */
export function renderMapRows(world, { maxDimension = 8192, startY = 0, endY } = {}) {
  const terrain = world?.layers?.height || world?.layers?.terrain;
  const biome = world?.layers?.biome, splat = world?.layers?.splat, alpha = world?.layers?.alpha;
  if (!terrain || !biome || !splat || !alpha || terrain.length % 2) throw new Error('Map file is missing terrain, biome, splat, or alpha data.');
  const terrainSide = Math.round(Math.sqrt(terrain.length / 2));
  const textureSide = Math.round(Math.sqrt(alpha.length));
  if (terrainSide < 3 || terrainSide * terrainSide * 2 !== terrain.length || textureSide < 2 || textureSide * textureSide !== alpha.length) throw new Error('Map render layers have invalid dimensions.');
  const biomeChannels = biome.length / alpha.length, splatChannels = splat.length / alpha.length;
  if (!Number.isInteger(biomeChannels) || biomeChannels !== BIOME.length || !Number.isInteger(splatChannels) || splatChannels !== SPLAT.length) throw new Error('Map render layers use an unsupported channel layout.');
  const topologyBuffer = world.layers.topology && Buffer.from(world.layers.topology);
  const topology = topologyBuffer && topologyBuffer.length % 4 === 0 ? new Uint32Array(topologyBuffer.buffer, topologyBuffer.byteOffset, topologyBuffer.byteLength / 4) : null;
  const topologySide = topology ? Math.round(Math.sqrt(topology.length)) : 0;
  if (topology && topologySide * topologySide !== topology.length) throw new Error('Map topology layer has invalid dimensions.');
  const width = Math.max(1, Math.min(8192, Math.floor(maxDimension))), height = width;
  startY = Math.max(0, Math.min(height, startY)); endY = Math.max(startY, Math.min(height, endY ?? height));
  const halfBuffer = Buffer.from(terrain);
  const heights = new Uint16Array(halfBuffer.buffer, halfBuffer.byteOffset, halfBuffer.byteLength / 2);
  const data = Buffer.allocUnsafe((width * 4 + 1) * (endY - startY));
  const scaleX = (terrainSide - 1) / width, scaleY = (terrainSide - 1) / height;
  const water = world.layers.water && world.layers.water.length === terrain.length ? Buffer.from(world.layers.water) : null;
  const waterValues = water && new Uint16Array(water.buffer, water.byteOffset, water.byteLength / 2);
  const texturePixels = alpha.length, biomeRgb = new Uint8Array(texturePixels * 3), splatRgb = new Uint8Array(texturePixels * 3);
  for (let p = 0; p < texturePixels; p++) {
    let bt = 0, br = 0, bg = 0, bb = 0, st = 0, sr = 0, sg = 0, sb = 0;
    for (let c = 0; c < biomeChannels; c++) { const q = biome[c * texturePixels + p]; bt += q; br += BIOME[c][0] * q; bg += BIOME[c][1] * q; bb += BIOME[c][2] * q; }
    for (let c = 0; c < splatChannels; c++) { const q = splat[c * texturePixels + p]; st += q; sr += SPLAT[c][0] * q; sg += SPLAT[c][1] * q; sb += SPLAT[c][2] * q; }
    const i = p * 3;
    biomeRgb[i] = bt ? br / bt : BIOME[1][0]; biomeRgb[i + 1] = bt ? bg / bt : BIOME[1][1]; biomeRgb[i + 2] = bt ? bb / bt : BIOME[1][2];
    splatRgb[i] = st ? sr / st : SPLAT[4][0]; splatRgb[i + 1] = st ? sg / st : SPLAT[4][1]; splatRgb[i + 2] = st ? sb / st : SPLAT[4][2];
  }

  // Rust's map arrays are indexed [z, x], where z=0 is the southern edge.
  // PNG row zero is the northern edge, so reverse raster rows while keeping x.
  const bilinearHalf = (values, side, x, y) => {
    const fx = clamp(x, 0, side - 1), fy = clamp(y, 0, side - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(side - 1, x0 + 1), y1 = Math.min(side - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0, i0 = y0 * side, i1 = y1 * side;
    const a = HALF[values[i0 + x0]], b = HALF[values[i0 + x1]], c = HALF[values[i1 + x0]], d = HALF[values[i1 + x1]];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  const bilinearMask = (values, side, x, y, mask) => {
    if (!values || !side) return 0;
    const fx = clamp(x, 0, side - 1), fy = clamp(y, 0, side - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(side - 1, x0 + 1), y1 = Math.min(side - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0;
    const a = values[y0 * side + x0] & mask ? 1 : 0, b = values[y0 * side + x1] & mask ? 1 : 0;
    const c = values[y1 * side + x0] & mask ? 1 : 0, d = values[y1 * side + x1] & mask ? 1 : 0;
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  const bilinearColor = (rgb, side, x, y, channel) => {
    const fx = clamp(x, 0, side - 1), fy = clamp(y, 0, side - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(side - 1, x0 + 1), y1 = Math.min(side - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    const a = rgb[(y0 * side + x0) * 3 + channel], b = rgb[(y0 * side + x1) * 3 + channel], c = rgb[(y1 * side + x0) * 3 + channel], d = rgb[(y1 * side + x1) * 3 + channel];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  for (let y = startY; y < endY; y++) {
    const row = (y - startY) * (width * 4 + 1); data[row] = 0;
    const terrainY = terrainSide - 1 - (y + 0.5) * scaleY;
    const texY = textureSide - 1 - (y + 0.5) * textureSide / height;
    const topoY = topology ? topologySide - 1 - (y + 0.5) * topologySide / height : 0;
    for (let x = 0; x < width; x++) {
      const terrainX = (x + 0.5) * scaleX;
      const elevation = bilinearHalf(heights, terrainSide, terrainX, terrainY);
      const west = bilinearHalf(heights, terrainSide, Math.max(0, terrainX - scaleX), terrainY), east = bilinearHalf(heights, terrainSide, Math.min(terrainSide - 1, terrainX + scaleX), terrainY);
      const north = bilinearHalf(heights, terrainSide, terrainX, Math.max(0, terrainY - scaleY)), south = bilinearHalf(heights, terrainSide, terrainX, Math.min(terrainSide - 1, terrainY + scaleY));
      const texX = (x + 0.5) * textureSide / width - 0.5;
      const topoX = topology ? (x + 0.5) * topologySide / width - 0.5 : 0;
      const topoXClamped = clamp(topoX, 0, topologySide - 1), topoYClamped = clamp(topoY, 0, topologySide - 1);
      const topo = topology ? topology[Math.round(topoYClamped) * topologySide + Math.round(topoXClamped)] : 0;
      const oceanCoverage = topology ? bilinearMask(topology, topologySide, topoXClamped, topoYClamped, 1 << 7) : 0;
      const riverCoverage = topology ? bilinearMask(topology, topologySide, topoXClamped, topoYClamped, 1 << 14) : 0;
      const lakeCoverage = topology ? bilinearMask(topology, topologySide, topoXClamped, topoYClamped, 1 << 16) : 0;
      const waterSurface = waterValues ? bilinearHalf(waterValues, terrainSide, terrainX, terrainY) : 0;
      const freshHeightCoverage = clamp((waterSurface - elevation - 0.015) / 0.09, 0, 1);
      let r, g, b;
      const ground = (() => {
        const sr = bilinearColor(splatRgb, textureSide, texX, texY, 0), sg = bilinearColor(splatRgb, textureSide, texX, texY, 1), sb = bilinearColor(splatRgb, textureSide, texX, texY, 2);
        const br = bilinearColor(biomeRgb, textureSide, texX, texY, 0), bg = bilinearColor(biomeRgb, textureSide, texX, texY, 1), bb = bilinearColor(biomeRgb, textureSide, texX, texY, 2);
        const biomeTint = 0.04, hillshade = clamp(0.96 + (west - east + north - south) * 0.035, 0.82, 1.14), altitude = clamp((elevation - 3) / 48, 0, 1) * 0.025;
        const baseR = sr * (1 - biomeTint) + br * biomeTint, baseG = sg * (1 - biomeTint) + bg * biomeTint, baseB = sb * (1 - biomeTint) + bb * biomeTint;
        return [baseR * hillshade + (235 - baseR) * altitude, baseG * hillshade + (235 - baseG) * altitude, baseB * hillshade + (235 - baseB) * altitude];
      })();
      const smoothCoverage = (coverage) => { const t = clamp((coverage - 0.08) / 0.84, 0, 1); return t * t * (3 - 2 * t); };
      const oceanBlend = topology ? smoothCoverage(oceanCoverage) : (elevation <= 0.78 ? 1 : 0);
      const freshCoverage = Math.max(smoothCoverage(riverCoverage), smoothCoverage(lakeCoverage), freshHeightCoverage);
      if (oceanBlend > 0 || freshCoverage > 0) {
        // At river mouths even a small ocean contribution must not discard the
        // larger freshwater mask. Blend both water types before mixing ground.
        const coverage = Math.max(oceanBlend, freshCoverage), sea = oceanBlend / coverage;
        const depth = Math.max(0, waterSurface - elevation);
        const oceanShade = clamp(1.04 - depth * .025 + (west - east + north - south) * .012, .78, 1.12);
        const freshShade = clamp(1.02 - depth * .012, .92, 1.08);
        const mix = (land, ocean, fresh) => land * (1 - coverage) + (ocean * oceanShade * sea + fresh * freshShade * (1 - sea)) * coverage;
        r = mix(ground[0], 11, 34); g = mix(ground[1], 58, 78); b = mix(ground[2], 74, 94);
      } else {
        // Splat is the visible ground layer. Biome weights affect gameplay and only
        // receive a light color grade here, so Arctic biome coverage can't wash out
        // otherwise green or sandy ground.
        [r, g, b] = ground;
      }
      const pixel = row + 1 + x * 4;
      data[pixel] = clamp(Math.round(r), 0, 255); data[pixel + 1] = clamp(Math.round(g), 0, 255); data[pixel + 2] = clamp(Math.round(b), 0, 255); data[pixel + 3] = 255;
    }
  }

  // The .map contains smoothed vector river paths in addition to the raster
  // topology mask. A thin antialiased stroke reconnects river mouths cleanly.
  const blendPathMask = (mask, maskWidth, left, top, color, opacity) => {
    for (let my = 0; my < mask.length / maskWidth; my++) {
      const y = top + my; if (y < startY || y >= endY) continue;
      for (let mx = 0; mx < maskWidth; mx++) {
        const coverage = mask[my * maskWidth + mx]; if (!coverage) continue;
        const x = left + mx, offset = (y - startY) * (width * 4 + 1) + 1 + x * 4;
        const alpha = coverage / 255 * opacity, inv = 1 - alpha;
        data[offset] = color[0] * alpha + data[offset] * inv;
        data[offset + 1] = color[1] * alpha + data[offset + 1] * inv;
        data[offset + 2] = color[2] * alpha + data[offset + 2] * inv;
      }
    }
  };
  const rasterStroke = (mask, maskWidth, left, top, a, b, radius) => {
    const minX = Math.max(left, Math.floor(Math.min(a.x, b.x) - radius - 1)), maxX = Math.min(left + maskWidth - 1, Math.ceil(Math.max(a.x, b.x) + radius + 1));
    const minY = Math.max(top, startY, Math.floor(Math.min(a.y, b.y) - radius - 1)), maxY = Math.min(top + Math.ceil(mask.length / maskWidth) - 1, endY - 1, Math.ceil(Math.max(a.y, b.y) + radius + 1));
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy, r2 = radius * radius;
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      let inside = 0;
      for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const vx = px + ox - a.x, vy = py + oy - a.y, t = len2 ? clamp((vx * dx + vy * dy) / len2, 0, 1) : 0;
        const ex = vx - dx * t, ey = vy - dy * t;
        if (ex * ex + ey * ey <= r2) inside++;
      }
      if (inside) { const index = (py - top) * maskWidth + px - left; mask[index] = Math.max(mask[index], Math.round(inside * 255 / 4)); }
    }
  };
  const mapSize = Number(world.size) || 0;
  if (mapSize > 0) for (const path of world.paths || []) if (/^river\b/i.test(path.name) && path.nodes?.length > 1) {
    const points = path.nodes.map((point) => ({ x: (point.x + mapSize / 2) * width / mapSize, y: (mapSize / 2 - point.z) * height / mapSize }));
    const pxPerMeter = width / mapSize, riverRadius = Math.max(2.5, Number(path.width || 8) * 0.62 * pxPerMeter), bankRadius = riverRadius + 2.2 * pxPerMeter;
    const left = Math.max(0, Math.floor(Math.min(...points.map((point) => point.x)) - bankRadius - 1));
    const right = Math.min(width - 1, Math.ceil(Math.max(...points.map((point) => point.x)) + bankRadius + 1));
    const top = Math.max(startY, Math.floor(Math.min(...points.map((point) => point.y)) - bankRadius - 1));
    const bottom = Math.min(endY - 1, Math.ceil(Math.max(...points.map((point) => point.y)) + bankRadius + 1));
    if (right < left || bottom < top) continue;
    const maskWidth = right - left + 1, maskHeight = bottom - top + 1;
    const bankMask = new Uint8Array(maskWidth * maskHeight), riverMask = new Uint8Array(maskWidth * maskHeight);
    for (let i = 1; i < points.length; i++) {
      rasterStroke(bankMask, maskWidth, left, top, points[i - 1], points[i], bankRadius);
      rasterStroke(riverMask, maskWidth, left, top, points[i - 1], points[i], riverRadius);
    }
    blendPathMask(bankMask, maskWidth, left, top, [180, 163, 128], 0.3);
    blendPathMask(riverMask, maskWidth, left, top, [34, 79, 96], 0.72);
  }

  return { width, height, startY, endY, data };
}

function encodePng(width, height, data) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  return { width, height, mime: 'image/png', bytes: Buffer.concat([PNG_SIGNATURE, pngChunk('IHDR', header), pngChunk('IDAT', zlib.deflateSync(data, { level: 6 })), pngChunk('IEND', Buffer.alloc(0))]) };
}

export function renderMapImage(world, options = {}) {
  const { width, height, data } = renderMapRows(world, options);
  return encodePng(width, height, data);
}

const previewFiles = (key) => {
  const safe = String(key || '').replace(/[^\w.-]/g, '_');
  return { image: path.join(env.dataDir, `terrain-map-${safe}.png`), meta: path.join(env.dataDir, `terrain-map-${safe}.json`) };
};

export function saveMapImage(key, image, meta) {
  const files = previewFiles(key);
  fs.mkdirSync(env.dataDir, { recursive: true });
  fs.writeFileSync(files.image, image.bytes);
  fs.writeFileSync(files.meta, JSON.stringify({ width: image.width, height: image.height, size: meta.size, seed: String(meta.seed), launchSite: meta.launchSite || null, monumentPrefabs: Array.isArray(meta.monumentPrefabs) ? meta.monumentPrefabs : [], renderedAt: Date.now() }));
}

export function loadMapImage(key, { includeBytes = true } = {}) {
  const files = previewFiles(key);
  try {
    const meta = JSON.parse(fs.readFileSync(files.meta, 'utf8'));
    if (!fs.existsSync(files.image)) return null;
    return { ...meta, imagePath: files.image, ...(includeBytes ? { bytes: fs.readFileSync(files.image) } : {}) };
  } catch { return null; }
}

export function deleteMapImage(key) {
  const files = previewFiles(key);
  fs.rmSync(files.image, { force: true });
  fs.rmSync(files.meta, { force: true });
}
