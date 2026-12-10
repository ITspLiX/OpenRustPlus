import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {connectFingerprint,validConnectCache,shaFile} from './connect-build-cache.mjs';

if (process.platform !== 'win32') throw new Error('Build Connect on Windows with the .NET Framework compiler installed.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function signArtifact(file) {
  const thumbprint=process.env.ORP_SIGN_CERT_THUMBPRINT;
  if(!thumbprint)return;
  if(!/^[a-f0-9]{40}$/i.test(thumbprint)||!process.env.ORP_SIGN_TIMESTAMP_URL)throw Error('Signing requires a certificate thumbprint and HTTPS timestamp URL.');
  execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',join(root,'scripts','sign-connect.ps1'),'-CertificateThumbprint',thumbprint,'-TimestampUrl',process.env.ORP_SIGN_TIMESTAMP_URL,'-SignToolPath',process.env.ORP_SIGNTOOL_PATH||'signtool.exe','-LiteralPath',file],{stdio:'inherit'});
}

const buildId=connectFingerprint(root),cachePath=join(root,'..','Versions','connect-build-cache.json');
const artifacts=['OpenRustPlus-Connect.zip','OpenRustPlus-Connect.zip.sha256','OpenRustPlus-Setup.exe','OpenRustPlus-Setup.exe.sha256','connect-version.json'].map(name=>join(root,'public','tools',name));
let cached;try{cached=JSON.parse(readFileSync(cachePath,'utf8'));}catch{}
if(process.env.ORP_FORCE_CONNECT_BUILD!=='1'&&validConnectCache(cached,buildId,artifacts)){console.log('Connect inputs unchanged; verified existing client archive and installer. Build '+buildId.slice(0,12));process.exit(0);}
execFileSync(process.execPath, [join(root, 'scripts', 'test-connect.mjs')], { stdio: 'inherit' });
const stage = mkdtempSync(join(tmpdir(), 'orp-connect-build-'));
const output = join(root, 'public', 'tools', 'OpenRustPlus-Connect.zip');
try {
  const version=JSON.stringify({buildId,format:1});writeFileSync(join(root,'public','tools','connect-version.json'),version);
  const compiler = join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  execFileSync(compiler, ['/nologo', '/target:winexe', `/out:${join(stage, 'OpenRustPlus-Connect.exe')}`, '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.Web.Extensions.dll', '/reference:System.Net.Http.dll', join(root, 'public', 'tools', 'Connect.cs')], { stdio: 'inherit' });
  copyFileSync(join(root, 'public', 'tools', 'rustplus-config.mjs'), join(stage, 'rustplus-config.mjs'));
  copyFileSync(join(root, 'docs', 'windows-connect.md'), join(stage, 'README.md'));
  execFileSync(compiler,['/nologo','/platform:x64','/target:winexe',`/out:${join(stage,'OpenRustPlus-RecentPlayers.exe')}`,'/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll','/reference:System.Net.Http.dll','/reference:System.Security.dll','/reference:System.IO.Compression.dll',join(root,'public','tools','RecentPlayers.cs')],{stdio:'inherit'});
  const recentChecks=join(stage,'RecentUpdateChecks.exe');
  execFileSync(compiler,['/nologo','/platform:x64','/target:exe','/main:RecentUpdateChecks',`/out:${recentChecks}`,'/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll','/reference:System.Net.Http.dll','/reference:System.Security.dll','/reference:System.IO.Compression.dll',join(root,'public','tools','RecentPlayers.cs'),join(root,'test','recent-update-checks.cs')],{stdio:'inherit'});
  execFileSync(recentChecks,[],{stdio:'inherit'});rmSync(recentChecks);
  const audioDir=join(root,'vendor','connect-audio');
  const facade=join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','assembly','GAC_MSIL','netstandard','v4.0_2.0.0.0__cc7b13ffcd2ddd51','netstandard.dll');
  execFileSync(compiler,['/nologo','/target:winexe',`/out:${join(stage,'OpenRustPlus-Audio.exe')}`,'/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.Extensions.dll','/reference:System.Net.Http.dll',`/reference:${facade}`,`/reference:${join(audioDir,'NAudio.Core.dll')}`,`/reference:${join(audioDir,'NAudio.Wasapi.dll')}`,join(root,'public','tools','AudioMonitor.cs')],{stdio:'inherit'});
  for(const name of ['NAudio.Core.dll','NAudio.Wasapi.dll','NAUDIO-LICENSE.txt'])copyFileSync(join(audioDir,name),join(stage,name));
  copyFileSync(join(root,'public','tools','audio-fingerprints.json'),join(stage,'audio-fingerprints.json'));
  const audioChecks=join(stage,'AudioChecks.exe');
  execFileSync(compiler,['/nologo','/target:exe','/main:AudioChecks',`/out:${audioChecks}`,'/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.Extensions.dll','/reference:System.Net.Http.dll',`/reference:${facade}`,`/reference:${join(audioDir,'NAudio.Core.dll')}`,`/reference:${join(audioDir,'NAudio.Wasapi.dll')}`,join(root,'public','tools','AudioMonitor.cs'),join(root,'test','audio-checks.cs')],{stdio:'inherit'});
  execFileSync(audioChecks,[join(stage,'audio-fingerprints.json')],{stdio:'inherit'});rmSync(audioChecks);
  const runtime = join(root, 'vendor', 'connect-node');
  if (existsSync(join(runtime, 'node.exe'))) {
    for (const name of ['node.exe', 'NODE-LICENSE.txt', 'runtime.json']) copyFileSync(join(runtime, name), join(stage, name));
    const metadata=JSON.parse(readFileSync(join(stage,'runtime.json'),'utf8'));metadata.connectBuildId=buildId;writeFileSync(join(stage,'runtime.json'),JSON.stringify(metadata,null,2));
  }
  for(const name of ['OpenRustPlus-Connect.exe','OpenRustPlus-RecentPlayers.exe','OpenRustPlus-Audio.exe'])signArtifact(join(stage,name));
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory($env:ORP_PACKAGE_SOURCE, $env:ORP_PACKAGE_ARCHIVE)'], {
    env: { ...process.env, ORP_PACKAGE_SOURCE: stage, ORP_PACKAGE_ARCHIVE: join(stage, '..', `${stage.split(/[\\/]/).pop()}.zip`) }, stdio: 'inherit',
  });
  const built = join(stage, '..', `${stage.split(/[\\/]/).pop()}.zip`);
  try { copyFileSync(built, output); } finally { rmSync(built, { force: true }); }
  const digest = createHash('sha256').update(readFileSync(output)).digest('hex');
  writeFileSync(`${output}.sha256`, `${digest}  OpenRustPlus-Connect.zip\n`);
  const setup = join(root, 'public', 'tools', 'OpenRustPlus-Setup.exe');
  execFileSync(compiler, ['/nologo', '/target:winexe', '/main:SetupWindow', `/out:${join(stage, 'OpenRustPlus-Setup.exe')}`, `/resource:${output},ConnectPayload`, '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.Web.Extensions.dll', '/reference:System.Net.Http.dll', '/reference:System.IO.Compression.dll', join(root, 'public', 'tools', 'Connect.cs'), join(root, 'public', 'tools', 'Setup.cs')], { stdio: 'inherit' });
  signArtifact(join(stage, 'OpenRustPlus-Setup.exe'));
  copyFileSync(join(stage, 'OpenRustPlus-Setup.exe'), setup);
  const checks = join(stage, 'SetupChecks.exe');
  execFileSync(compiler, ['/nologo', '/target:exe', '/main:SetupChecks', `/out:${checks}`, `/resource:${output},ConnectPayload`, '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.Web.Extensions.dll', '/reference:System.Net.Http.dll', '/reference:System.IO.Compression.dll', join(root, 'public', 'tools', 'Connect.cs'), join(root, 'public', 'tools', 'Setup.cs'), join(root, 'test', 'setup-checks.cs')], { stdio: 'inherit' });
  execFileSync(checks, [], { stdio: 'inherit' });
  writeFileSync(`${setup}.sha256`, `${createHash('sha256').update(readFileSync(setup)).digest('hex')}  OpenRustPlus-Setup.exe\n`);
  console.log(`Built ${output}\nSHA-256: ${digest}`);
  writeFileSync(cachePath,JSON.stringify({buildId,artifacts:Object.fromEntries(artifacts.map(file=>[file.split(/[\\/]/).pop(),shaFile(file)]))},null,2));
} finally { rmSync(stage, { recursive: true, force: true }); }
