import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
if (process.platform !== 'win32') throw new Error('Prepare the Windows runtime on Windows.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = 'https://nodejs.org/dist/latest-v22.x/';
const response = await fetch(base + 'SHASUMS256.txt', { redirect: 'error', signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error('Could not obtain official Node.js checksums.');
const match = /^([a-f0-9]{64})\s+(node-v22\.\d+\.\d+-win-x64\.zip)$/m.exec(await response.text());
if (!match) throw new Error('Official Windows x64 runtime not found.');
const download = await fetch(base + match[2], { redirect: 'error', signal: AbortSignal.timeout(120000) });
if (!download.ok) throw new Error('Node.js runtime download failed.');
const bytes = Buffer.from(await download.arrayBuffer());
if (bytes.length > 100000000 || createHash('sha256').update(bytes).digest('hex') !== match[1]) throw new Error('Runtime checksum mismatch or oversized archive.');
const stage = mkdtempSync(join(tmpdir(), 'orp-node-'));
try {
  const archive = join(stage, 'node.zip'), extracted = join(stage, 'unpacked');
  writeFileSync(archive, bytes);
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:ORP_NODE_ZIP,$env:ORP_NODE_DIR)'], { env: { ...process.env, ORP_NODE_ZIP: archive, ORP_NODE_DIR: extracted } });
  const source = join(extracted, match[2].slice(0, -4));
  const output = join(root, 'vendor', 'connect-node'); mkdirSync(output, { recursive: true });
  copyFileSync(join(source, 'node.exe'), join(output, 'node.exe'));
  copyFileSync(join(source, 'LICENSE'), join(output, 'NODE-LICENSE.txt'));
  writeFileSync(join(output, 'runtime.json'), JSON.stringify({ archive: match[2], sha256: match[1], source: base }, null, 2));
  console.log(`Verified and prepared ${match[2]}`);
} finally { rmSync(stage, { recursive: true, force: true }); }
