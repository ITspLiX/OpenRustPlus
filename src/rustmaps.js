// Holt die .map-Datei eines Prozedural-Servers automatisch von rustmaps.com (API v4, eigener API-Key nötig)
import zlib from 'node:zlib';

const BASE = (process.env.RUSTMAPS_API_BASE || 'https://api.rustmaps.com').replace(/\/$/, '');
const MAX_FILE = 400 * 1024 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class RustMapsError extends Error {}

function safeApiErrors(body, key = '') {
  const errors = body?.meta?.errors;
  const text = Array.isArray(errors) ? errors.filter((item) => typeof item === 'string').join('; ') : typeof errors === 'string' ? errors : '';
  return text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(key, '[redacted]').slice(0, 220).trim();
}

function sameSeed(a, b) {
  try { return BigInt(a) === BigInt(b); } catch { return false; }
}

export async function fetchMapRender({ key, size, seed, fetchFn = fetch }) {
  if (!key) throw new RustMapsError('Configure a RustMaps API key in Admin.');
  const seedText = String(seed ?? '');
  if (!Number.isInteger(size) || size < 1000 || size > 6000 || !/^\d{1,20}$/.test(seedText) || !sameSeed(seedText, seedText) || BigInt(seedText) <= 0n) throw new RustMapsError('The server did not provide a valid procedural map seed and size.');
  const response = await fetchFn(`${BASE}/v4/maps/${size}/${seedText}?staging=false`, { headers: { 'X-API-Key': key, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    const body = await response.json().catch(() => null), detail = safeApiErrors(body, key);
    if (response.status === 401 || response.status === 403) throw new RustMapsError('RustMaps rejected the key or its map access.' + (detail ? ` ${detail}` : ''));
    throw new RustMapsError(`RustMaps render lookup failed (HTTP ${response.status})${detail ? `: ${detail}` : '.'}`);
  }
  const body = await response.json(), data = body?.data ?? body;
  if (data?.size !== size || !sameSeed(data?.seed, seedText) || data.isCustomMap || data.isStaging) throw new RustMapsError('RustMaps returned a map that does not match this server.');
  if (!data.rawImageUrl || !hostOk(data.rawImageUrl)) throw new RustMapsError('RustMaps did not return a trusted map render URL.');
  return { size, seed, imageUrl: data.rawImageUrl, pageUrl: data.url || null, saveVersion: data.saveVersion };
}

const hostOk = (u) => {
  try {
    const x = new URL(u), base = new URL(BASE);
    if (x.username || x.password || x.hash) return false;
    if (x.origin === base.origin) return x.protocol === 'https:' || ['localhost','127.0.0.1','[::1]'].includes(x.hostname);
    return x.protocol === 'https:' && (!x.port || x.port === '443') && (x.hostname === 'rustmaps.com' || x.hostname.endsWith('.rustmaps.com'));
  } catch { return false; }
};

export async function fetchMapRenderImage(url, {fetchFn=fetch, maxBytes=16*1024*1024}={}) {
  if (!hostOk(url)) throw new RustMapsError('Untrusted map image URL.');
  const response=await fetchFn(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'image/png,image/jpeg,image/webp'}});
  if(!response.ok || Number(response.headers.get('content-length')||0)>maxBytes || !response.body) throw new RustMapsError('Map image unavailable or too large.');
  const reader=response.body.getReader(),chunks=[];let length=0;
  try { for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>maxBytes)throw new RustMapsError('Map image too large.');chunks.push(Buffer.from(value));} }
  catch(error){await reader.cancel().catch(()=>{});throw error;}
  finally{reader.releaseLock();}
  const bytes=Buffer.concat(chunks,length);
  const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'?'image/webp':null;
  if(!mime)throw new RustMapsError('Unsupported map image format.');
  return {bytes,mime};
}

async function api(key, method, path, body) {
  const r = await fetch(BASE + path, {
    method, headers: { 'X-API-Key': key, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000),
  });
  let j = null; try { j = await r.json(); } catch { /* kein JSON */ }
  if (r.status === 401 || r.status === 403) throw new RustMapsError('RustMaps lehnt den API-Key ab (ungültig oder keine Berechtigung für diese Funktion)');
  if (r.status === 429) throw Object.assign(new RustMapsError('RustMaps-Rate-Limit erreicht'), { rateLimited: true });
  return { status: r.status, data: j?.data ?? j, meta: j?.meta };
}

function unzipFirstMap(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new RustMapsError('ZIP-Datei beschädigt');
  let p = buf.readUInt32LE(e + 16); const n = buf.readUInt16LE(e + 10);
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new RustMapsError('ZIP-Datei beschädigt');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lho = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + el + cl;
    if (!name.toLowerCase().endsWith('.map')) continue;
    if (usize > MAX_FILE) throw new RustMapsError('Map-Datei zu groß');
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28), data = buf.subarray(start, start + csize);
    return method === 0 ? data : zlib.inflateRawSync(data, { maxOutputLength: usize + 1024 });
  }
  throw new RustMapsError('Im ZIP liegt keine .map-Datei');
}

export function normalizeDownload(buf) {
  if (buf[0] === 0x50 && buf[1] === 0x4b) return unzipFirstMap(buf);                              // ZIP
  if (buf[0] === 0x1f && buf[1] === 0x8b) return zlib.gunzipSync(buf, { maxOutputLength: MAX_FILE }); // gzip
  return buf;
}

// status(text) meldet Fortschritt; Rückgabe: Buffer der .map-Datei
export async function fetchMapFile({ key, size, seed, status = () => {}, waitMs = Number(process.env.RUSTMAPS_POLL_MS) || 15000, maxWaitMs = 15 * 60000 }) {
  const path = `/v4/maps/${size}/${seed}?staging=false`;
  const t0 = Date.now(); let requested = false, noUrl = 0;
  for (;;) {
    let r;
    try { r = await api(key, 'GET', path); } catch (e) { if (e.rateLimited) { status('Rate-Limit, warte …'); await sleep(60000); continue; } throw e; }
    if (r.status === 200 && r.data?.downloadUrl) {
      if (!hostOk(r.data.downloadUrl)) throw new RustMapsError(`Download-Adresse nicht erlaubt (${new URL(r.data.downloadUrl).hostname})`);
      status('Lade Karten-Datei herunter …');
      const d = await fetch(r.data.downloadUrl, { signal: AbortSignal.timeout(5 * 60000) });
      if (!d.ok) throw new RustMapsError(`Download fehlgeschlagen (HTTP ${d.status})`);
      if (Number(d.headers.get('content-length') || 0) > MAX_FILE) throw new RustMapsError('Map-Datei zu groß');
      const buf = Buffer.from(await d.arrayBuffer()); if (buf.length > MAX_FILE) throw new RustMapsError('Map-Datei zu groß');
      return normalizeDownload(buf);
    }
    if (r.status === 200) { // Karte bekannt, aber (noch) ohne Download-Adresse
      if (!requested && ++noUrl >= 2) throw new RustMapsError('RustMaps liefert für diese Karte keine Download-Adresse (evtl. nicht im Tarif enthalten)');
    } else if (r.status === 404 && !requested) {
      status('Karte bei RustMaps noch nicht vorhanden – Erzeugung wird angefordert …');
      const g = await api(key, 'POST', '/v4/maps', { size, seed, staging: false });
      if (![200, 201, 202, 409].includes(g.status)) throw new RustMapsError(`Erzeugung abgelehnt (HTTP ${g.status}${g.meta?.errors ? ': ' + JSON.stringify(g.meta.errors).slice(0, 120) : ''})`);
      requested = true;
    } else if (![404, 409].includes(r.status) && r.status >= 400) throw new RustMapsError(`RustMaps-Fehler (HTTP ${r.status})${safeApiErrors(r, key) ? `: ${safeApiErrors(r, key)}` : ''}`);
    if (Date.now() - t0 > maxWaitMs) throw new RustMapsError('Zeitüberschreitung: RustMaps hat die Karte nicht rechtzeitig fertiggestellt');
    status('Warte auf RustMaps …'); await sleep(waitMs);
  }
}
