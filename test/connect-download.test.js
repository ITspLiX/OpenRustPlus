import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { personalizeConnectZip, createConnectDownload } from '../src/connect-download.js';

// Independently produced by .NET ZipArchive, including a deflated entry.
const original = Buffer.from('UEsDBBQAAAAIAJKEbF0A3tl3GQAAABEAAAAMAAAAbGF1bmNoZXIudHh0yi/KTM/MS8xRyEkszUvOSC0CAAAA//8DAFBLAQIUABQAAAAIAJKEbF0A3tl3GQAAABEAAAAMAAAAAAAAAAAAAAAAAAAAAABsYXVuY2hlci50eHRQSwUGAAAAAAEAAQA6AAAAQwAAAAAA', 'base64');
test('installer download appends only a validated origin and matching checksum', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'orp-installer-')); t.after(() => rm(dir, {recursive:true,force:true}));
  const file=path.join(dir,'setup.exe'); await writeFile(file,Buffer.from('MZtest executable'));
  const download=createConnectDownload(file,true), result=await download('https://orp.example.com');
  const body=result.body, size=body.readUInt32LE(body.length-12);
  assert.equal(body.subarray(-8).toString(),'ORPSET01');
  assert.deepEqual(JSON.parse(body.subarray(body.length-12-size,body.length-12)),{appUrl:'https://orp.example.com'});
  assert.equal(createHash('sha256').update(body).digest('hex'),result.checksum);
  await assert.rejects(download('https://user:secret@example.com'));
  await assert.rejects(download('http://remote.example.com'));
});
function entries(zip) {
  const end = zip.length - 22, out = new Map();
  let p = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const n = zip.readUInt16LE(p + 28), local = zip.readUInt32LE(p + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const bytes = zip.subarray(start, start + zip.readUInt32LE(p + 20));
    out.set(zip.subarray(p + 46, p + 46 + n).toString(), zip.readUInt16LE(p + 10) === 8 ? inflateRawSync(bytes).toString() : bytes.toString());
    p += 46 + n + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  assert.equal(p, end);
  return out;
}
test('Connect ZIP preserves compressed entries and adds a URL-only profile', () => {
  const result = personalizeConnectZip(original, 'https://orp.example.com');
  assert.deepEqual(entries(result), new Map([['launcher.txt', 'original launcher'], ['OpenRustPlus-server.json', '{\n  "appUrl": "https://orp.example.com"\n}\n']]));
  assert.deepEqual(result.subarray(0, 67), original.subarray(0, 67));
  assert.throws(() => personalizeConnectZip(result, 'https://orp.example.com'), /already/);
  for (const url of ['http://remote.example', 'https://user:secret@example.com', 'https://example.com/path', 'file:///tmp/config']) assert.throws(() => personalizeConnectZip(original, url));
  assert.throws(() => personalizeConnectZip(Buffer.from('bad'), 'https://example.com'), /Invalid/);
  for (const url of ['http://localhost:8080', 'http://127.0.0.1:18083', 'http://[::1]:8080']) assert.equal(entries(personalizeConnectZip(original, url)).size, 2);
});
test('Connect download cache matches checksum and refreshes when source changes', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'orp-connect-zip-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const filename = path.join(dir, 'Connect.zip'), download = createConnectDownload(filename);
  await assert.rejects(download('https://example.com'), { code: 'ENOENT' });
  await writeFile(filename, original);
  const [a,b] = await Promise.all([download('https://example.com'), download('https://example.com')]);
  assert.equal(a,b); assert.equal(a.checksum, createHash('sha256').update(a.body).digest('hex'));
  assert.notEqual((await download('https://other.example.com')).checksum, a.checksum);
  await writeFile(filename, Buffer.from('invalid archive')); await assert.rejects(download('https://example.com'));
  await writeFile(filename, original); assert.equal((await download('https://example.com')).checksum, a.checksum);
});
test('HTTP Connect downloads allow signed-in viewers and checksum describes the personalized ZIP', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'orp-connect-http-'));
  process.env.DATA_DIR = dir; process.env.PUBLIC_URL = 'https://orp.example.com';
  const auth = await import('../src/auth.js'), { createServer } = await import('../src/server.js');
  auth.addUser('owner', 'test-password-1', 'admin'); auth.addUser('guest', 'test-password-2', 'viewer');
  const server = createServer({ app: { data: {}, save() {} }, rust: Object.assign(new EventEmitter(), { s: {} }), heat: {}, settings: { data: {} }, pairing: {}, commands: {}, polls: new EventEmitter(), mapjob: new EventEmitter() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); await rm(dir, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.address().port}/api/connect/download`;
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url, { headers: { Cookie: `orp=${auth.makeToken({ username: 'guest' })}` } })).status,200);
  const options = { headers: { Cookie: `orp=${auth.makeToken({ username: 'owner' })}` } };
  const response = await fetch(url,options); assert.equal(response.status,200); assert.equal(response.headers.get('cache-control'),'private, no-store');
  const bytes = Buffer.from(await response.arrayBuffer()), files = entries(bytes);
  assert.deepEqual(JSON.parse(files.get('OpenRustPlus-server.json')), { appUrl: 'https://orp.example.com' });
  assert.ok(files.has('OpenRustPlus-Connect.exe')); assert.ok(files.has('rustplus-config.mjs'));
  assert.equal(await (await fetch(url + '?checksum=1',options)).text(), `${createHash('sha256').update(bytes).digest('hex')}  OpenRustPlus-Connect.zip\n`);
  const installer = await fetch(url+'?format=installer',{headers:{Cookie:`orp=${auth.makeToken({username:'guest'})}`}});
  assert.equal(installer.status,200);assert.match(installer.headers.get('content-disposition'),/OpenRustPlus-Setup.exe/);
  const setup=Buffer.from(await installer.arrayBuffer());assert.equal(setup.subarray(0,2).toString(),'MZ');
  const length=setup.readUInt32LE(setup.length-12);
  assert.deepEqual(JSON.parse(setup.subarray(setup.length-12-length,setup.length-12)),{appUrl:'https://orp.example.com'});
  assert.equal(await (await fetch(url+'?format=installer&checksum=1',options)).text(),`${createHash('sha256').update(setup).digest('hex')}  OpenRustPlus-Setup.exe\n`);
});
