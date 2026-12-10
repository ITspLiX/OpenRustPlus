export function parseRustMapFilename(filename) {
  const value = String(filename || '');
  let match = /^proceduralmap[._](\d+)[._](\d+)[._](\d+)(?:_[^/\\]*)?\.map$/i.exec(value);
  if (match) return { size: match[1], seed: match[2], version: Number(match[3]) };
  match = /^procedural__([0-9]{1,5})_([A-Za-z0-9_-]+)_([0-9]{1,20})\.map$/i.exec(value)
    || /^([0-9]{1,5})_([A-Za-z0-9_-]+)_([0-9]{1,20})\.map$/i.exec(value);
  if (match) return { size: match[1], seed: match[3], version: 0 };
  return null;
}

function integerText(value) {
  const text = String(value ?? '').trim();
  if (!/^\d{1,20}$/.test(text)) return null;
  try { return BigInt(text).toString(); } catch { return null; }
}

export function isMatchingRustMapFilename(filename, info) {
  const match = parseRustMapFilename(filename);
  const size = integerText(info?.mapSize), seed = integerText(info?.seed);
  return !!match && size === BigInt(match.size).toString() && seed === BigInt(match.seed).toString();
}

export async function findMatchingRustMapFiles(files, info) {
  if (!files || typeof files[Symbol.iterator] !== 'function') throw new Error('Select one or more .map files from the Rust maps folder.');
  const matches = [];
  for (const entry of files) {
    const handle = entry?.getFile ? entry : null;
    const file = handle ? null : (entry?.file || entry);
    const name = String(handle?.name || file?.name || '');
    if (!isMatchingRustMapFilename(name, info)) continue;
    const parsed = parseRustMapFilename(name);
    matches.push({ name, version: parsed.version, getFile: () => handle ? handle.getFile() : Promise.resolve(file) });
  }
  matches.sort((a, b) => b.version - a.version || a.name.localeCompare(b.name));
  if (!matches.length) throw new Error(`No selected Rust map matches the connected server (size ${info?.mapSize}, seed ${info?.seed}). Select the .map files from the Rust maps folder; the matching file will be chosen automatically.`);
  const file = await matches[0].getFile();
  if (!file?.size) throw new Error('The matching Rust map file is empty.');
  return { name: matches[0].name, file };
}

export async function findMatchingRustMap(directory, info) {
  if (!directory || typeof directory.entries !== 'function') throw new Error('Choose the Rust game’s maps folder first.');
  const matches = [];
  for await (const [name, handle] of directory.entries()) {
    if (handle.kind !== 'file' || !isMatchingRustMapFilename(name, info)) continue;
    const parsed = parseRustMapFilename(name);
    matches.push({ name, version: parsed.version, handle });
  }
  matches.sort((a, b) => b.version - a.version);
  if (!matches.length) throw new Error(`No cached Rust map matches size ${info?.mapSize} and seed ${info?.seed}. Join the paired server in Rust once, then retry.`);
  const file = await matches[0].handle.getFile();
  if (!file?.size) throw new Error('The matching Rust map file is empty.');
  return { name: matches[0].name, file };
}
