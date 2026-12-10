export const BASE_LIMITS = Object.freeze({ perServer: 10, screenshotsPerBase: 5, screenshotBytes: 1024 * 1024 });

export function validateBaseInput(input, mapSize) {
  const name = String(input?.name || '').trim();
  const description = String(input?.description || '').trim();
  const x = Number(input?.x), y = Number(input?.y);
  const mapHeading = input?.mapHeading === undefined ? 0 : input.mapHeading;
  if (!Number.isFinite(mapHeading) || mapHeading < 0 || mapHeading >= 360) throw new Error('Map heading must be a number from 0 to less than 360 degrees.');
  if (!name || name.length > 60) throw new Error('Base name must be 1–60 characters.');
  if (description.length > 500) throw new Error('Base description must be at most 500 characters.');
  if (!Number.isFinite(mapSize) || mapSize <= 0 || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > mapSize || y > mapSize) throw new Error('Base position is outside the active server map.');
  return { name, description, x, y, mapHeading };
}

export function imageExtension(mime, bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > BASE_LIMITS.screenshotBytes) throw new Error('Screenshot must be between 1 byte and 1 MB.');
  if (mime === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (mime === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (mime === 'image/webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  throw new Error('Only valid JPEG, PNG, and WebP screenshots are supported.');
}
