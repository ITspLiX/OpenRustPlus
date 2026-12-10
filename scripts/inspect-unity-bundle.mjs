import fs from 'node:fs';
import path from 'node:path';

function lz4(source, size) {
  const out = Buffer.alloc(size); let s = 0, d = 0;
  while (s < source.length) {
    const token = source[s++]; let literals = token >>> 4;
    if (literals === 15) { let b; do { b = source[s++]; literals += b; } while (b === 255); }
    if (s + literals > source.length || d + literals > size) throw new Error('Invalid LZ4 literals');
    source.copy(out, d, s, s + literals); s += literals; d += literals;
    if (s === source.length) break;
    const offset = source.readUInt16LE(s); s += 2; let count = token & 15;
    if (count === 15) { let b; do { b = source[s++]; count += b; } while (b === 255); }
    count += 4; if (!offset || offset > d || d + count > size) throw new Error('Invalid LZ4 match');
    for (let i = 0; i < count; i++) { out[d] = out[d - offset]; d++; }
  }
  if (d !== size) throw new Error('Invalid LZ4 output size'); return out;
}
const unpack = (bytes, size, flags) => {
  const type = flags & 63;
  if (type === 0) { if (bytes.length !== size) throw new Error('Invalid uncompressed size'); return bytes; }
  if (type === 2 || type === 3) return lz4(bytes, size);
  throw new Error(`Unsupported Unity compression ${type}`);
};

const [filename, match, output, rangeOffset, rangeLength] = process.argv.slice(2);
if (!filename) throw new Error('Usage: node scripts/inspect-unity-bundle.mjs FILE [ENTRY_SUBSTRING OUTPUT_FILE]');
const fd = fs.openSync(filename, 'r');
try {
  const read = (offset, size) => { const b = Buffer.alloc(size); if (fs.readSync(fd, b, 0, size, offset) !== size) throw new Error('Truncated bundle'); return b; };
  const header = read(0, 256); let p = 0;
  const str = () => { const end = header.indexOf(0, p); if (end < 0) throw new Error('Invalid header'); const value = header.toString('utf8', p, end); p = end + 1; return value; };
  if (str() !== 'UnityFS') throw new Error('Not a UnityFS bundle');
  const version = header.readUInt32BE(p); p += 4; str(); const engine = str();
  const total = Number(header.readBigUInt64BE(p)); p += 8;
  const compressed = header.readUInt32BE(p), uncompressed = header.readUInt32BE(p + 4), flags = header.readUInt32BE(p + 8); p += 12;
  if (compressed > 32 * 1024 * 1024 || uncompressed > 32 * 1024 * 1024) throw new Error('Oversized bundle index');
  if (version >= 7) p = Math.ceil(p / 16) * 16;
  const indexAt = flags & 128 ? total - compressed : p;
  const index = unpack(read(indexAt, compressed), uncompressed, flags); let q = 16;
  const count = index.readInt32BE(q); q += 4; const blocks = []; let dataAt = flags & 128 ? p : indexAt + compressed;
  if (flags & 512) dataAt = Math.ceil(dataAt / 16) * 16;
  let sourceAt = dataAt, offset = 0;
  for (let i = 0; i < count; i++) {
    const size = index.readUInt32BE(q), packed = index.readUInt32BE(q + 4), compression = index.readUInt16BE(q + 8); q += 10;
    blocks.push({ offset, sourceAt, size, packed, compression }); sourceAt += packed; offset += size;
  }
  const nodes = index.readInt32BE(q); q += 4; const entries = [];
  for (let i = 0; i < nodes; i++) {
    const start = Number(index.readBigInt64BE(q)), size = Number(index.readBigInt64BE(q + 8)); q += 20;
    const end = index.indexOf(0, q); if (end < 0) throw new Error('Invalid bundle entry');
    entries.push({ name: index.toString('utf8', q, end), offset: start, size }); q = end + 1;
  }
  console.log(JSON.stringify({ engine, blocks: count, entries }, null, 2));
  if (match && output) {
    const exact = entries.filter((entry) => entry.name === match);
    const selected = exact.length ? exact : entries.filter((entry) => entry.name.includes(match));
    if (selected.length !== 1) throw new Error(`Expected one matching entry, found ${selected.length}`);
    const source=selected[0], relativeStart=rangeOffset===undefined?0:Number(rangeOffset),length=rangeLength===undefined?source.size-relativeStart:Number(rangeLength);
    if(!Number.isSafeInteger(relativeStart)||!Number.isSafeInteger(length)||relativeStart<0||length<0||relativeStart+length>source.size)throw new Error('Invalid entry range');
    const entry={...source,offset:source.offset+relativeStart,size:length}, out = fs.openSync(path.resolve(output), 'wx');
    try {
      for (const block of blocks) {
        const start = Math.max(entry.offset, block.offset), end = Math.min(entry.offset + entry.size, block.offset + block.size);
        if (start >= end) continue;
        if ((block.compression & 63) === 0) {
          for(let at=start;at<end;at+=8*1024*1024){
            const bytes=read(block.sourceAt+at-block.offset,Math.min(8*1024*1024,end-at));
            let written=0;while(written<bytes.length)written+=fs.writeSync(out,bytes,written,bytes.length-written);
          }
        }
        else {
          const bytes = unpack(read(block.sourceAt, block.packed), block.size, block.compression);
          fs.writeSync(out, bytes.subarray(start - block.offset, end - block.offset));
        }
      }
    } finally { fs.closeSync(out); }
    console.log(`Extracted ${entry.size} bytes to ${path.resolve(output)}`);
  }
} finally { fs.closeSync(fd); }
