import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { encodeCheckin, decodeCheckin, fcmRegister, getExpoPushToken, registerWithRustPlus, appImportEndpoint, importConfigToApp, findBrowser, captureAuthToken, bridgeScript, trustedTokenOrigin, TOKEN_ORIGIN, firebaseId, writeConfigFile, main } from '../public/tools/rustplus-config.mjs';

// Referenz: die Protobuf-Bibliothek, die auch die App für FCM verwendet
const req = createRequire(createRequire(import.meta.url).resolve('@liamcottle/push-receiver/package.json'));
const protobuf = req('protobufjs'); const Long = req('long');
const protoFile = path.join(path.dirname(req.resolve('./package.json')), 'src', 'gcm', 'checkin.proto');
const root = await protobuf.load(protoFile);
const CheckinRequest = root.lookupType('checkin_proto.AndroidCheckinRequest');
const CheckinResponse = root.lookupType('checkin_proto.AndroidCheckinResponse');
const reference = (androidId, securityToken) => Buffer.from(CheckinRequest.encode(CheckinRequest.create({
  userSerialNumber: 0, checkin: { type: 3, chromeBuild: { platform: 2, chromeVersion: '63.0.3234.0', channel: 1 } }, version: 3,
  id: androidId ? Long.fromString(androidId) : undefined, securityToken: securityToken ? Long.fromString(securityToken, true) : undefined,
})).finish());

test('Check-in-Anfrage ist byte-gleich zur Referenzbibliothek', () => {
  assert.deepEqual(encodeCheckin(), reference());
  assert.deepEqual(encodeCheckin('4123456789012345678', '9876543210987654321'), reference('4123456789012345678', '9876543210987654321'));
  assert.deepEqual(encodeCheckin('14123456789012345678', '18446744073709551615'), reference('14123456789012345678', '18446744073709551615')); // über 2^63
  assert.deepEqual(encodeCheckin('1', '1'), reference('1', '1'));
});

const responseBytes = (id, tok) => Buffer.from(CheckinResponse.encode(CheckinResponse.create({ statsOk: true, timeMsec: Long.fromNumber(Date.now()), digest: '1-abc', settingsDiff: false, marketOk: true, androidId: Long.fromString(id, true), securityToken: Long.fromString(tok, true), versionInfo: 'x' })).finish());

test('Check-in-Antwort wird korrekt gelesen, kaputte Antworten werden abgelehnt', () => {
  assert.deepEqual(decodeCheckin(responseBytes('4123456789012345678', '9876543210987654321')), { androidId: '4123456789012345678', securityToken: '9876543210987654321' });
  assert.deepEqual(decodeCheckin(responseBytes('18446744073709551615', '1')), { androidId: '18446744073709551615', securityToken: '1' });
  assert.throws(() => decodeCheckin(Buffer.alloc(0)), /bad-response/);
  assert.throws(() => decodeCheckin(Buffer.from([0x39, 1, 2])), /bad-response/);            // fixed64 abgeschnitten
  assert.throws(() => decodeCheckin(Buffer.from([0x22, 0x7f, 1])), /bad-response/);          // Länge größer als Daten
  assert.throws(() => decodeCheckin(Buffer.from([0x0b])), /bad-response/);                   // unbekannter Wire-Typ
  assert.throws(() => decodeCheckin(Buffer.alloc(12, 0x80)), /bad-response/);                // Varint ohne End-Byte
});

// Fake-Server für Google, Expo und Rust+
function fake({ registerReplies = ['token=FCM-TOKEN-1:abc'], installBody = { authToken: { token: 'INSTALL-AUTH' } }, status = {} } = {}) {
  const calls = []; let reg = 0;
  const fetchFn = async (url, opts) => {
    const u = new URL(url); calls.push({ url: String(url), host: u.host, path: u.pathname, opts });
    if (status[u.host]) return new Response('geheim', { status: status[u.host] });
    if (u.host === 'firebaseinstallations.googleapis.com') return new Response(JSON.stringify(installBody));
    if (u.pathname === '/checkin') return new Response(responseBytes('4123456789012345678', '9876543210987654321'));
    if (u.pathname === '/c2dm/register3') return new Response(registerReplies[Math.min(reg++, registerReplies.length - 1)]);
    if (u.host === 'exp.host') return new Response(JSON.stringify({ data: { expoPushToken: 'ExponentPushToken[abc]' } }));
    if (u.host.startsWith('companion-rust')) return new Response('{}');
    if (u.pathname.endsWith('/api/accounts/import')) return new Response('{"id":"imported"}');
    return new Response('nein', { status: 404 });
  };
  return { fetchFn, calls };
}

test('FCM-Registrierung: Reihenfolge, Header, Formular und Ergebnis', async () => {
  const { fetchFn, calls } = fake();
  const r = await fcmRegister({ apiKey: 'test-client-key', fetchFn, sleep: async () => {} });
  assert.deepEqual(r, { gcm: { androidId: '4123456789012345678', securityToken: '9876543210987654321' }, fcm: { token: 'FCM-TOKEN-1:abc' } });
  assert.deepEqual(calls.map((c) => c.path), ['/v1/projects/rust-companion-app/installations', '/checkin', '/c2dm/register3']);
  const inst = JSON.parse(calls[0].opts.body); assert.equal(inst.appId, '1:976529667804:android:d6f1ddeb4403b338fea619'); assert.match(inst.fid, /^[A-Za-z0-9_-]{23}$/); assert.equal(inst.authVersion, 'FIS_v2');
  assert.equal(calls[0].opts.headers['X-Android-Package'], 'com.facepunch.rust.companion');
  assert.equal(calls.every((c) => c.opts.redirect === 'error'), true);
  assert.equal(calls[1].opts.headers['Content-Type'], 'application/x-protobuf'); assert.deepEqual(Buffer.from(calls[1].opts.body), encodeCheckin());
  const form = new URLSearchParams(calls[2].opts.body);
  assert.equal(calls[2].opts.headers.Authorization, 'AidLogin 4123456789012345678:9876543210987654321');
  assert.equal(form.get('device'), '4123456789012345678'); assert.equal(form.get('X-Goog-Firebase-Installations-Auth'), 'INSTALL-AUTH'); assert.equal(form.get('sender'), '976529667804');
});

test('FCM-Registrierung: wiederholt bei „Error“, gibt nach 6 Fehlversuchen auf, meldet HTTP-Fehler ohne Antworttext', async () => {
  const ok = fake({ registerReplies: ['Error=PHONE_REGISTRATION_ERROR', 'Error=SERVICE_NOT_AVAILABLE', 'token=T2:x'] });
  assert.equal((await fcmRegister({ apiKey: 'test-client-key', fetchFn: ok.fetchFn, sleep: async () => {} })).fcm.token, 'T2:x');
  assert.equal(ok.calls.filter((c) => c.path === '/c2dm/register3').length, 3);
  const bad = fake({ registerReplies: ['Error=X'] }); const sleeps = [];
  await assert.rejects(fcmRegister({ apiKey: 'test-client-key', fetchFn: bad.fetchFn, sleep: async (ms) => { sleeps.push(ms); } }), /gcm-register-failed/); assert.deepEqual(sleeps, [1000, 2000, 4000, 8000, 8000]);
  await assert.rejects(fcmRegister({ apiKey: 'test-client-key', fetchFn: fake({ status: { 'android.clients.google.com': 503 } }).fetchFn, sleep: async () => {} }), (e) => /HTTP 503/.test(e.message) && !/geheim/.test(e.message));
  await assert.rejects(fcmRegister({ apiKey: 'test-client-key', fetchFn: fake({ installBody: {} }).fetchFn }), /no-installation-token/);
  await assert.rejects(fcmRegister({ apiKey: 'test-client-key', fetchFn: fake({ registerReplies: ['kein-token'] }).fetchFn }), /no-fcm-token/);
});

test('Token bridge only runs on the trusted Rust+ origin', () => {
  assert.match(firebaseId(), /^[A-Za-z0-9_-]{23}$/);
  assert.equal(trustedTokenOrigin(TOKEN_ORIGIN), true);
  assert.equal(trustedTokenOrigin('http://localhost:8080'), false);
  assert.equal(trustedTokenOrigin('https://companion-rust.facepunch.com.evil.test'), false);
  assert.match(bridgeScript(), /location\.origin ===/);
  assert.match(bridgeScript(), /companion-rust\.facepunch\.com/);
});

test('Direct import requires HTTPS and sends the one-time code only as a bearer header', async () => {
  assert.equal(appImportEndpoint('https://rust.example.org/base/'), 'https://rust.example.org/base/api/accounts/import');
  assert.equal(appImportEndpoint('http://localhost:8080'), 'http://localhost:8080/api/accounts/import');
  assert.throws(() => appImportEndpoint('http://rust.example.org'), /invalid-app-url/);
  assert.throws(() => appImportEndpoint('https://user:pass@rust.example.org'), /invalid-app-url/);
  let call;
  await importConfigToApp('https://rust.example.org', 'a'.repeat(43), 'Bot', { rustplus_auth_token: 'secret' }, async (url, options) => { call = { url, options }; return new Response('{}'); });
  assert.equal(call.url, 'https://rust.example.org/api/accounts/import');
  assert.equal(call.options.headers.Authorization, `Bearer ${'a'.repeat(43)}`);
  assert.equal(call.options.redirect, 'error');
  assert.equal(JSON.parse(call.options.body).config.rustplus_auth_token, 'secret');
});

test('Config output uses restrictive permissions and refuses an overwrite unless forced', () => {
  const cwd = tmp(), file = path.join(cwd, 'rustplus.config.json');
  try {
    writeConfigFile(file, '{"secret":"first"}');
    assert.throws(() => writeConfigFile(file, '{"secret":"second"}'), /file-exists/);
    writeConfigFile(file, '{"secret":"second"}', { force: true });
    assert.equal(fs.readFileSync(file, 'utf8'), '{"secret":"second"}');
    if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('Expo-Token und Rust+-Anmeldung senden die erwarteten Daten', async () => {
  const { fetchFn, calls } = fake();
  assert.equal(await getExpoPushToken('FCM', fetchFn), 'ExponentPushToken[abc]');
  const b = JSON.parse(calls[0].opts.body); assert.deepEqual([b.type, b.appId, b.deviceToken, b.projectId, b.development], ['fcm', 'com.facepunch.rust.companion', 'FCM', '49451aca-a822-41e6-ad59-955718d0ff9c', false]);
  assert.match(b.deviceId, /^[0-9a-f-]{36}$/);
  await registerWithRustPlus('AUTH', 'ExponentPushToken[abc]', fetchFn);
  assert.deepEqual(JSON.parse(calls[1].opts.body), { AuthToken: 'AUTH', DeviceId: 'rustplus.js', PushKind: 3, PushToken: 'ExponentPushToken[abc]' });
  await assert.rejects(getExpoPushToken('x', fake({ status: { 'exp.host': 500 } }).fetchFn), /HTTP 500/);
  await assert.rejects(getExpoPushToken('x', async () => new Response('x'.repeat(1024 * 1024 + 1))), /response-too-large/);
});

test('Browser wird gefunden: eigene Angabe, Windows, macOS, Linux, nichts', () => {
  assert.equal(findBrowser({ CHROME_PATH: '/x/chrome' }, 'linux', () => false), '/x/chrome');
  const win = findBrowser({ ProgramFiles: 'C:\\P', 'ProgramFiles(x86)': 'C:\\P86' }, 'win32', (p) => /msedge/.test(p) && /P86/.test(p));
  assert.match(win, /P86.*msedge\.exe$/);
  assert.equal(findBrowser({}, 'darwin', (p) => /Google Chrome/.test(p)), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  assert.equal(findBrowser({}, 'linux', (p) => p === '/usr/bin/chromium'), '/usr/bin/chromium');
  assert.equal(findBrowser({}, 'linux', () => false), null);
});

const tmp = () => fs.mkdtempSync(path.join(process.cwd(), '.test-tmp-orp-cfg-'));

test('Ablauf: schreibt gültige Datei (nur für den Besitzer lesbar), überschreibt nicht ohne --force', async () => {
  const { fetchFn, calls } = fake(); const cwd = tmp(); const logs = []; let captured;
  const deps = { fetchFn, cwd, log: (s) => logs.push(s), env: { RUSTPLUS_FIREBASE_API_KEY: 'test-client-key', LANG: 'de_DE.UTF-8', ORP_LOGIN_URL: 'https://attacker.invalid', ORP_BROWSER_FLAGS: '--disable-web-security' }, sleep: async () => {}, capture: async (o) => { captured = o; return 'RUSTPLUS-AUTH-TOKEN'; } };
  assert.equal(await main([], deps), 0);
  const file = path.join(cwd, 'rustplus.config.json'); const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(cfg, { fcm_credentials: { gcm: { androidId: '4123456789012345678', securityToken: '9876543210987654321' }, fcm: { token: 'FCM-TOKEN-1:abc' } }, expo_push_token: 'ExponentPushToken[abc]', rustplus_auth_token: 'RUSTPLUS-AUTH-TOKEN' });
  // dieselbe Prüfung wie beim Import in der App (src/pairing.js)
  assert.ok(cfg.fcm_credentials.gcm.androidId && cfg.fcm_credentials.gcm.securityToken);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(captured.loginUrl, 'https://companion-rust.facepunch.com/login');
  assert.equal(captured.extraFlags, undefined);
  assert.deepEqual(calls.map((c) => c.host).slice(-2), ['exp.host', 'companion-rust.facepunch.com']);          // Rust+-Anmeldung zuletzt
  assert.ok(logs.some((l) => l.includes('Done:')) && logs.some((l) => l.includes('1/4')));
  assert.ok(logs.every((l) => !l.includes('Fertig')));
  assert.equal(await main([], deps), 1); assert.ok(logs.at(-1).includes('--force'));
  assert.equal(await main(['--force'], deps), 0);
  assert.equal(await main(['--out', 'sub.json'], deps), 0); assert.ok(fs.existsSync(path.join(cwd, 'sub.json')));
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('Ablauf: direkter Import speichert standardmäßig keine lokale Token-Datei', async () => {
  const { fetchFn, calls } = fake(), cwd = tmp(), logs = [];
  const deps = { fetchFn, cwd, log: (s) => logs.push(s), env: { RUSTPLUS_FIREBASE_API_KEY: 'test-client-key', LANG: 'en_US.UTF-8' }, sleep: async () => {}, capture: async () => 'RUSTPLUS-AUTH-TOKEN' };
  try {
    assert.equal(await main(['--app', 'https://openrustplus.example', '--code', 'a'.repeat(43)], deps), 0);
    const imported = calls.find((c) => c.path === '/api/accounts/import');
    assert.equal(imported.opts.headers.Authorization, `Bearer ${'a'.repeat(43)}`);
    assert.equal(JSON.parse(imported.opts.body).config.rustplus_auth_token, 'RUSTPLUS-AUTH-TOKEN');
    assert.deepEqual(fs.readdirSync(cwd), []);
    assert.ok(logs.some((s) => s.includes('added directly to OpenRustPlus')));
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('Ablauf: Fehler werden verständlich gemeldet, es wird keine Datei geschrieben', async () => {
  const cwd = tmp(); const logs = []; const base = { cwd, log: (s) => logs.push(s), env: { RUSTPLUS_FIREBASE_API_KEY: 'test-client-key', LANG: 'en_US.UTF-8' }, sleep: async () => {} };
  assert.equal(await main([], { ...base, fetchFn: fake().fetchFn, capture: async () => { throw new Error('browser-closed'); } }), 1);
  assert.match(logs.at(-1), /Failed: The browser was closed before the login finished/);
  assert.equal(await main([], { ...base, fetchFn: fake({ status: { 'exp.host': 500 } }).fetchFn, capture: async () => 'x'.repeat(20) }), 1);
  assert.match(logs.at(-1), /HTTP 500/);
  assert.equal(fs.readdirSync(cwd).length, 0);
  assert.equal(await main(['--help'], base), 0); assert.match(logs.at(-1), /--force/);
  assert.equal(await main(['--out'], base), 1);
  fs.rmSync(cwd, { recursive: true, force: true });
});

// Echter Browser (nur wenn ORP_TEST_CHROME gesetzt ist): Login-Seite → Seitenwechsel auf anderen Ursprung → postMessage
const CHROME = process.env.ORP_TEST_CHROME;
test('pre-cancelled registration makes no external requests', async () => {
  const controller = new AbortController(); controller.abort(); let requests = 0;
  const result = await main(['--app', 'https://example.com', '--code', 'a'.repeat(43)], {
    signal: controller.signal, log() {}, capture: async () => 'unused',
    fetchFn: async () => { requests++; throw new Error('Unexpected request'); },
  });
  assert.equal(result, 1); assert.equal(requests, 0);
});
const serve = (handler) => new Promise((res) => { const s = http.createServer(handler).listen(0, '127.0.0.1', () => res(s)); });
test('Browser cancellation closes its temporary profile after the login page loads', { skip: !CHROME }, async () => {
  const controller = new AbortController(); let pageLoaded = false;
  const server = await serve((req, res) => {
    pageLoaded = true; res.setHeader('content-type', 'text/html'); res.end('Local cancellation test');
    setTimeout(() => controller.abort(), 150);
  });
  const profiles = () => fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('orp-login-'));
  const before = new Set(profiles());
  try {
    await assert.rejects(captureAuthToken({ browser: CHROME, loginUrl: `http://127.0.0.1:${server.address().port}/`, headless: true, signal: controller.signal }), /cancelled/);
    assert.equal(pageLoaded, true);
    assert.deepEqual(profiles().filter((name) => !before.has(name)), []);
  } finally { server.close(); }
});
test('Echter Browser: Token von einer nicht vertrauenswürdigen Origin wird ignoriert', { skip: !CHROME }, async () => {
  const b = await serve((rq, rs) => { rs.setHeader('content-type', 'text/html'); rs.end('<script>setTimeout(()=>window.__orpToken(JSON.stringify({SteamId:"7656119800000001",Token:"UNTRUSTED-TOKEN-123"})),300)</script>ok'); });
  const a = await serve((rq, rs) => { rs.setHeader('content-type', 'text/html'); rs.end(`<script>setTimeout(()=>{location.href="http://localhost:${b.address().port}/"},300)</script>Start`); });
  try {
    await assert.rejects(captureAuthToken({ browser: CHROME, loginUrl: `http://127.0.0.1:${a.address().port}/`, headless: true, timeoutMs: 2500 }), /login-timeout/);
  } finally { a.close(); b.close(); }
});

test('Echter Browser: Zeitüberschreitung und Aufräumen des temporären Profils', { skip: !CHROME }, async () => {
  const s = await serve((rq, rs) => { rs.setHeader('content-type', 'text/html'); rs.end('nichts passiert'); });
  const profiles = () => fs.readdirSync(os.tmpdir()).filter((d) => d.startsWith('orp-login-'));
  const before = new Set(profiles());
  try {
    await assert.rejects(captureAuthToken({ browser: CHROME, loginUrl: `http://127.0.0.1:${s.address().port}/`, headless: true, timeoutMs: 2500 }), /login-timeout/);
  } finally { s.close(); }
  await new Promise((r) => setTimeout(r, 4000));
  assert.deepEqual(profiles().filter((d) => !before.has(d)), []); // kein neues Profil bleibt liegen
});
