export function parseMapFilename(filename) {
  const value = String(filename || '');
  let match = /^proceduralmap[._](\d+)[._](\d+)[._](\d+)(?:_[^/\\]*)?\.map$/i.exec(value);
  if (match) return { size: match[1], seed: match[2], version: Number(match[3]), format: 'legacy' };
  // Current Rust cache names: procedural__<size>_<map-id>_<seed>.map
  match = /^procedural__([0-9]{1,5})_([A-Za-z0-9_-]+)_([0-9]{1,20})\.map$/i.exec(value);
  if (match) return { size: match[1], seed: match[3], version: null, format: 'current' };
  // Dedicated cache exports may omit the procedural prefix but preserve size and seed.
  match = /^([0-9]{1,5})_([A-Za-z0-9_-]+)_([0-9]{1,20})\.map$/i.exec(value);
  if (match) return { size: match[1], seed: match[3], version: null, format: 'cache' };
  // Custom map cache files commonly end in the server seed but do not encode map size.
  match = /^.+_([0-9]{1,20})\.map$/i.exec(value);
  if (match) return { size: null, seed: match[1], version: null, format: 'custom-cache' };
  return null;
}

export function validateMapFilename(filename, info, { allowSeedMismatch = false } = {}) {
  const parsed = parseMapFilename(filename);
  if (!parsed) return { filenameChecked: false };
  const sizeMatches = parsed.size == null || BigInt(parsed.size) === BigInt(info.mapSize);
  const seedMatches = BigInt(parsed.seed) === BigInt(String(info.seed));
  if (!sizeMatches || (!seedMatches && !allowSeedMismatch)) {
    throw new Error('The uploaded map filename does not match the active server seed and size.');
  }
  return {
    filenameChecked: true,
    filenameVersion: parsed.version,
    filenameFormat: parsed.format,
    ...(seedMatches ? {} : { filenameSeed: parsed.seed, filenameSeedMatches: false }),
  };
}
export function resourcesMatchServer(resources, info) {
  if (!resources || !info || resources.size !== info.mapSize) return false;
  const seed = resources.meta?.boundSeed ?? resources.meta?.seed;
  return seed === undefined || seed === info.seed;
}
