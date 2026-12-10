import { readFile, lstat, realpath } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

export async function verifyDeployment(directory) {
  const root = await realpath(directory), manifestPath = path.join(root, 'DEPLOY-MANIFEST.json');
  const info = await lstat(manifestPath);
  if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('Invalid deployment manifest.');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (!Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 5000) throw new Error('Invalid manifest file list.');
  const seen = new Set();
  for (const file of manifest.files) {
    const name = file?.path;
    if (typeof name !== 'string' || name.length > 1000 || !name.split('/').every((part) => /^[\w.@-]+$/.test(part) && !['.', '..'].includes(part)) || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('Invalid manifest entry.');
    const key = process.platform === 'win32' ? name.toLowerCase() : name;
    if (seen.has(key)) throw new Error('Duplicate manifest entry.');
    seen.add(key);
    let location = root;
    const parts = name.split('/');
    for (let i = 0; i < parts.length; i++) {
      location = path.join(location, parts[i]);
      const entry = await lstat(location);
      if (entry.isSymbolicLink() || (i < parts.length - 1 ? !entry.isDirectory() : !entry.isFile())) throw new Error(`Unexpected file type: ${name}`);
    }
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(location)) hash.update(chunk);
    if (hash.digest('hex') !== file.sha256) throw new Error(`Checksum mismatch: ${name}`);
  }
  return { files: seen.size, createdAt: manifest.createdAt };
}
