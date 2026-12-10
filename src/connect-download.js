import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';

const PROFILE = 'OpenRustPlus-server.json';
// Detect only an embedded certificate table, not certificate validity/trust.
// Signed installers must remain byte-for-byte unchanged when downloaded.
export function hasAuthenticodeTable(bytes) {
  if (bytes.length < 64 || bytes.subarray(0, 2).toString() !== 'MZ') return false;
  const pe = bytes.readUInt32LE(60);
  if (pe + 24 > bytes.length || bytes.readUInt32LE(pe) !== 0x4550) return false;
  const optional = pe + 24, length = bytes.readUInt16LE(pe + 20);
  if (optional + length > bytes.length || length < 2) throw new Error('Invalid setup PE header');
  const magic = bytes.readUInt16LE(optional), directory = magic === 0x10b ? 96 : magic === 0x20b ? 112 : null;
  if (directory === null || length < directory + 40) throw new Error('Invalid setup PE directories');
  if (bytes.readUInt32LE(optional + directory - 4) < 5) return false;
  const offset = bytes.readUInt32LE(optional + directory + 32), size = bytes.readUInt32LE(optional + directory + 36);
  if (!offset && !size) return false;
  if (!offset || size < 8 || offset % 8 || offset + size > bytes.length || bytes.readUInt32LE(offset) < 8 || bytes.readUInt32LE(offset) > size || bytes.readUInt16LE(offset + 6) !== 2) throw new Error('Invalid setup certificate table');
  return true;
}
// Append a stored profile without decompressing or recompressing the portable runtime.
// Standard ZIP records: https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT
export function personalizeConnectZip(zip, appUrl) {
  const url = new URL(appUrl);
  if (url.origin !== appUrl || url.username || url.password ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) throw new Error('Invalid Connect application origin');
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50 && i + 22 + zip.readUInt16LE(i + 20) === zip.length) { end = i; break; }
  }
  if (end < 0) throw new Error('Invalid Connect ZIP');
  const count = zip.readUInt16LE(end + 10), length = zip.readUInt32LE(end + 12), offset = zip.readUInt32LE(end + 16);
  if (zip.readUInt32LE(end + 4) || zip.readUInt16LE(end + 8) !== count || count >= 65534 || offset + length !== end) throw new Error('Unsupported Connect ZIP');
  let cursor = offset;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || zip.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Invalid ZIP directory');
    const names = zip.readUInt16LE(cursor + 28), extra = zip.readUInt16LE(cursor + 30), comment = zip.readUInt16LE(cursor + 32);
    if (zip.subarray(cursor + 46, cursor + 46 + names).toString() === PROFILE) throw new Error('Connect ZIP already has a server profile');
    cursor += 46 + names + extra + comment;
  }
  if (cursor !== end) throw new Error('Invalid ZIP directory size');
  const name = Buffer.from(PROFILE), data = Buffer.from(JSON.stringify({ appUrl }, null, 2) + '\n');
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = Buffer.alloc(30), central = Buffer.alloc(46);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(33, 12);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8); central.writeUInt16LE(33, 14);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42);
  const added = Buffer.concat([local, name, data]), directory = Buffer.concat([central, name]), tail = Buffer.from(zip.subarray(end));
  tail.writeUInt16LE(count + 1, 8); tail.writeUInt16LE(count + 1, 10); tail.writeUInt32LE(length + directory.length, 12); tail.writeUInt32LE(offset + added.length, 16);
  return Buffer.concat([zip.subarray(0, offset), added, zip.subarray(offset, end), directory, tail]);
}

export function createConnectDownload(filename, installer = false) {
  let cached;
  return async (origin) => {
    const info = await stat(filename), key = `${origin}:${info.mtimeMs}:${info.size}`;
    if (cached?.key !== key) {
      const promise = readFile(filename).then((zip) => {
        let body;
        if (installer) {
          // Reuse the origin validator; the profile contains no credentials.
          const url = new URL(origin);
          if (url.origin !== origin || url.username || url.password || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) throw new Error('Invalid Connect application origin');
          if (zip.subarray(0,2).toString() !== 'MZ') throw new Error('Invalid setup executable');
          const profile = Buffer.from(JSON.stringify({ appUrl: origin }));
          const size = Buffer.alloc(4); size.writeUInt32LE(profile.length);
          body = hasAuthenticodeTable(zip) ? zip : Buffer.concat([zip,profile,size,Buffer.from('ORPSET01')]);
        } else body = personalizeConnectZip(zip, origin);
        return { body, checksum: createHash('sha256').update(body).digest('hex') };
      });
      cached = { key, promise };
      promise.catch(() => { if (cached?.promise === promise) cached = undefined; });
    }
    return cached.promise;
  };
}
