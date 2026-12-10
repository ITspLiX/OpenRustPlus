import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
if (process.platform !== 'win32') throw new Error('Native Connect checks require Windows.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const stage = mkdtempSync(join(tmpdir(), 'orp-connect-check-'));
try {
  const compiler = join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const binary = join(stage, 'ConnectChecks.exe');
  writeFileSync(join(stage, 'rustplus-config.mjs'), `export async function main(args, {log, signal}) {
    if (args[3] === 'd'.repeat(43)) { log('No Chrome/Edge found. Set the environment variable CHROME_PATH to the executable.'); return 1; }
    if (args[3] === 'e'.repeat(43)) { log('1/4 Registering with Google (FCM)'); log('Failed: HTTP 403 (firebaseinstallations.googleapis.com)'); return 1; }
    if (args[3] === 'c'.repeat(43)) { if (!signal.aborted) await new Promise(resolve => signal.addEventListener('abort', resolve, {once:true})); return 1; }
    if (args[0] !== '--app' || args[1] !== 'https://example.com/' || args[2] !== '--code' || args[3] !== 'a'.repeat(43) || process.env.ORP_CODE) return 9;
    for (let i=1;i<=4;i++) log(i+'/4 simulated stage');
    return 0;
  }`);
  writeFileSync(join(stage, 'OpenRustPlus-server.json'), JSON.stringify({ appUrl: 'https://example.com' }));
  execFileSync(compiler, ['/nologo', '/target:exe', '/main:ConnectChecks', '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.Web.Extensions.dll', '/reference:System.Net.Http.dll', `/out:${binary}`, join(root, 'public', 'tools', 'Connect.cs'), join(root, 'test', 'connect-ui-checks.cs')], { stdio: 'inherit' });
  execFileSync(binary, [], { stdio: 'inherit', timeout: 20000 });
  const runtime = join(root, 'vendor', 'connect-node', 'node.exe');
  if (existsSync(runtime)) {
    copyFileSync(runtime, join(stage, 'node.exe'));
    writeFileSync(join(stage, 'OpenRustPlus-server.json'), JSON.stringify({ appUrl: 'https://example.com' }));
    execFileSync(binary, [], { stdio: 'inherit', timeout: 20000 });
  }
} finally { rmSync(stage, { recursive: true, force: true }); }
