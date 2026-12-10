import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { verifyDeployment } from './deploy-manifest.mjs';
if (process.platform !== 'win32') throw new Error('Prepare this deployment bundle on Windows to build the Connect executable.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(root, 'scripts', 'prepare-genetics-ocr.mjs')], { stdio: 'inherit', cwd: root });
const tests = readdirSync(join(root, 'test')).filter((name) => name.endsWith('.test.js')).map((name) => join(root, 'test', name));
execFileSync(process.execPath, ['--test', ...tests], { stdio: 'inherit', cwd: root });
execFileSync(process.execPath, [join(root, 'scripts', 'build-connect.mjs')], { stdio: 'inherit', cwd: root });
const stage = mkdtempSync(join(tmpdir(), 'orp-deploy-'));
const releases = resolve(root, '..', 'Versions');
mkdirSync(releases, { recursive: true });
const output = join(releases, `OpenRustPlus-deploy-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`);
try {
  const included = ['src', 'public', 'scripts', 'test', 'docs', 'Dockerfile', 'docker-compose.yml', '.dockerignore', '.env.example', '.env.live.example', '.env.test.example', 'package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'THIRD_PARTY_NOTICES.md'];
  for (const name of included) cpSync(join(root, name), join(stage, name), { recursive: true, filter: (source) => !source.toLowerCase().endsWith('.exe') || source === join(root, 'public', 'tools', 'OpenRustPlus-Setup.exe') });
  const files = [];
  function walk(directory) {
    for (const name of readdirSync(directory).sort()) {
      const path = join(directory, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.push({ path: relative(stage, path).replaceAll('\\', '/'), sha256: createHash('sha256').update(readFileSync(path)).digest('hex') });
    }
  }
  walk(stage);
  if (files.some(({ path }) => /(^|\/)(?:\.env|users\.json|rustplus\.config\.json)$/.test(path) || /(^|\/)(?:node_modules|data[^/]*|\.git)\//.test(path) && !path.startsWith('src/data/'))) throw new Error('Unexpected private data in deployment bundle.');
  writeFileSync(join(stage, 'DEPLOY-MANIFEST.json'), JSON.stringify({ createdAt: new Date().toISOString(), files }, null, 2));
  await verifyDeployment(stage);
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', String.raw`Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip=[IO.Compression.ZipFile]::Open($env:ORP_DEPLOY_OUTPUT,'Create'); try { foreach($file in [IO.Directory]::GetFiles($env:ORP_DEPLOY_SOURCE,'*',[IO.SearchOption]::AllDirectories)) { $name=$file.Substring($env:ORP_DEPLOY_SOURCE.Length+1).Replace('\','/'); [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file,$name) | Out-Null } } finally { $zip.Dispose() }`], { env: { ...process.env, ORP_DEPLOY_SOURCE: stage, ORP_DEPLOY_OUTPUT: output }, stdio: 'inherit' });
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', String.raw`
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip=[IO.Compression.ZipFile]::OpenRead($env:ORP_DEPLOY_OUTPUT)
    try {
      $reader=New-Object IO.StreamReader($zip.GetEntry('DEPLOY-MANIFEST.json').Open())
      try { $manifest=$reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
      if($zip.Entries.Count -ne $manifest.files.Count+1){throw 'Unexpected archive contents'}
      foreach($file in $manifest.files){
        $entry=$zip.GetEntry($file.path); if(!$entry){throw 'Missing archive entry'}
        $stream=$entry.Open(); $hash=[Security.Cryptography.SHA256]::Create()
        try { $actual=[BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','').ToLowerInvariant(); if($actual -ne $file.sha256){throw 'Archive checksum mismatch'} }
        finally { $hash.Dispose(); $stream.Dispose() }
      }
      Write-Output ('Verified '+$manifest.files.Count+' archived files.')
    } finally { $zip.Dispose() }
  `], { env: { ...process.env, ORP_DEPLOY_OUTPUT: output }, stdio: 'inherit' });
  const checksum = createHash('sha256').update(readFileSync(output)).digest('hex');
  writeFileSync(`${output}.sha256`, `${checksum}  ${relative(releases, output)}\n`);
  console.log(`Deployment bundle: ${output}\n${files.length} files; SHA-256: ${checksum}`);
} catch (error) { rmSync(output, { force: true }); rmSync(`${output}.sha256`, { force: true }); throw error; }
finally { rmSync(stage, { recursive: true, force: true }); }
