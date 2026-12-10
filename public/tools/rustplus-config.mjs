#!/usr/bin/env node
// rustplus-config – erzeugt rustplus.config.json (FCM-Zugangsdaten + Rust+-Token) für OpenRustPlus.
// Eine Datei, keine Abhängigkeiten, Node 22 oder neuer. Der Steam-Login läuft in deinem Chrome/Edge
// mit einem frischen, temporären Profil und ohne abgeschaltete Browser-Sicherheit.
//
//   node rustplus-config.mjs [--out rustplus.config.json] [--force]
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, existsSync, fsyncSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { setTimeout as sleepWithSignal } from 'node:timers/promises';

// Öffentliche Kennwerte der Rust+-Companion-App (dieselben wie im offiziellen Android-Client)
const APP = {
  projectId: 'rust-companion-app', gcmSenderId: '976529667804',
  gmsAppId: '1:976529667804:android:d6f1ddeb4403b338fea619', packageName: 'com.facepunch.rust.companion',
  packageCert: 'E28D05345FB78A7A1A63D70F4A302DBF426CA5AD', expoProjectId: '49451aca-a822-41e6-ad59-955718d0ff9c',
};
const FIREBASE_CLIENT = 'android-min-sdk/23 fire-core/20.0.0 device-name/a21snnxx device-brand/samsung device-model/a21s android-installer/com.android.vending fire-android/30 fire-installations/17.0.0 fire-fcm/22.0.0 android-platform/ kotlin/1.9.23 android-target-sdk/34';
const LOGIN_URL = 'https://companion-rust.facepunch.com/login';

// ---------- Google-Check-in: minimales Protobuf (Aufbau wie in der Referenzbibliothek, per Test verglichen) ----------
const varint = (n) => { let v = BigInt.asUintN(64, BigInt(n)); const b = []; do { let x = Number(v & 0x7fn); v >>= 7n; if (v) x |= 0x80; b.push(x); } while (v); return Buffer.from(b); };
const tag = (field, wire) => varint((field << 3) | wire);
const vint = (field, n) => Buffer.concat([tag(field, 0), varint(n)]);
const str = (field, s) => { const b = Buffer.from(s); return Buffer.concat([tag(field, 2), varint(b.length), b]); };
const msg = (field, ...parts) => { const b = Buffer.concat(parts); return Buffer.concat([tag(field, 2), varint(b.length), b]); };
const fixed64 = (field, n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt.asUintN(64, BigInt(n))); return Buffer.concat([tag(field, 1), b]); };

export function encodeCheckin(androidId, securityToken) {
  return Buffer.concat([
    androidId ? vint(2, androidId) : Buffer.alloc(0),
    msg(4, vint(12, 3), msg(13, vint(1, 2), str(2, '63.0.3234.0'), vint(3, 1))),
    securityToken ? fixed64(13, securityToken) : Buffer.alloc(0),
    vint(14, 3), vint(22, 0),
  ]);
}

export function decodeCheckin(buf) {
  if (!Buffer.isBuffer(buf)) throw new Error('bad-response');
  let i = 0; const out = {};
  const readVarint = () => { let r = 0n; for (let n = 0; n < 10; n++) { if (i >= buf.length) throw new Error('bad-response'); const b = buf[i++]; if (n === 9 && (b & 0xfe)) throw new Error('bad-response'); r |= BigInt(b & 0x7f) << BigInt(n * 7); if (!(b & 0x80)) return r; } throw new Error('bad-response'); };
  while (i < buf.length) {
    const rawTag = readVarint(); if (rawTag > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('bad-response');
    const t = Number(rawTag), field = t >> 3, wire = t & 7; if (!field) throw new Error('bad-response');
    if (wire === 0) readVarint();
    else if (wire === 1) { if (i + 8 > buf.length) throw new Error('bad-response'); const v = buf.readBigUInt64LE(i); i += 8; if (field === 7) out.androidId = String(v); if (field === 8) out.securityToken = String(v); }
    else if (wire === 2) { const rawLen = readVarint(); if (rawLen > BigInt(buf.length - i)) throw new Error('bad-response'); i += Number(rawLen); }
    else if (wire === 5) { if (i + 4 > buf.length) throw new Error('bad-response'); i += 4; }
    else throw new Error('bad-response');
  }
  if (!out.androidId || !out.securityToken) throw new Error('bad-response');
  return out;
}

// ---------- Google FCM, Expo und Rust+ ----------
async function responseBytes(res, maxBytes = 1024 * 1024) {
  if (!res.body?.getReader) {
    const b = Buffer.from(await res.arrayBuffer());
    if (b.length > maxBytes) throw new Error('response-too-large');
    return b;
  }
  const reader = res.body.getReader(), parts = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > maxBytes) { await reader.cancel(); throw new Error('response-too-large'); }
      parts.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(parts, size);
}

async function request(fetchFn, url, { json, form, binary, headers = {} }) {
  const body = json ? JSON.stringify(json) : form ? new URLSearchParams(form).toString() : binary;
  const type = json ? 'application/json' : form ? 'application/x-www-form-urlencoded' : 'application/x-protobuf';
  const res = await fetchFn(url, { method: 'POST', redirect: 'error', headers: { 'Content-Type': type, Accept: '*/*', ...headers }, body, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${new URL(url).host})`); // Antworttext nie ausgeben: kann Tokens enthalten
  const bytes = await responseBytes(res);
  return binary ? bytes : bytes.toString('utf8');
}

export const firebaseId = () => { const b = randomBytes(17); b[0] = 0b01110000 | (b[0] & 0b00001111); return b.toString('base64url'); };

export function writeConfigFile(out, contents, { force = false } = {}) {
  const temp = force ? `${out}.${process.pid}.${randomUUID()}.tmp` : null;
  let fd, created = false;
  try {
    fd = openSync(temp || out, 'wx', 0o600);
    created = true;
    writeFileSync(fd, contents);
    fsyncSync(fd); closeSync(fd); fd = undefined;
    if (force) renameSync(temp, out);
    chmodSync(out, 0o600); // Unter Windows gelten zusätzlich die ACLs des Zielordners.
  } catch (e) {
    if (created && !force) try { unlinkSync(out); } catch { /* Fehler wird unten gemeldet */ }
    if (e.code === 'EEXIST') throw new Error('file-exists');
    throw e;
  } finally {
    if (fd !== undefined) try { closeSync(fd); } catch { /* bereits geschlossen */ }
    if (temp) try { unlinkSync(temp); } catch { /* rename hat den Temp-Pfad entfernt */ }
  }
}

export async function fcmRegister({ apiKey = process.env.RUSTPLUS_FIREBASE_API_KEY, fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  if (typeof apiKey !== 'string' || !apiKey.trim() || /[\r\n]/.test(apiKey)) throw new Error('Set RUSTPLUS_FIREBASE_API_KEY to the Firebase client key for the Rust companion project. Never commit it.');
  const inst = JSON.parse(await request(fetchFn, `https://firebaseinstallations.googleapis.com/v1/projects/${APP.projectId}/installations`, {
    json: { fid: firebaseId(), appId: APP.gmsAppId, authVersion: 'FIS_v2', sdkVersion: 'a:17.0.0' },
    headers: { Accept: 'application/json', 'X-Android-Package': APP.packageName, 'X-Android-Cert': APP.packageCert, 'x-firebase-client': FIREBASE_CLIENT, 'x-firebase-client-log-type': '3', 'x-goog-api-key': apiKey, 'User-Agent': 'Dalvik/2.1.0 (Linux; U; Android 11; SM-A217F Build/RP1A.200720.012)' },
  }));
  const authToken = inst?.authToken?.token;
  if (!authToken) throw new Error('no-installation-token');

  const { androidId, securityToken } = decodeCheckin(await request(fetchFn, 'https://android.clients.google.com/checkin', { binary: encodeCheckin() }));

  const form = {
    device: androidId, app: APP.packageName, cert: APP.packageCert, app_ver: '1', 'X-subtype': APP.gcmSenderId, 'X-app_ver': '1', 'X-osv': '29',
    'X-cliv': 'fiid-21.1.1', 'X-gmsv': '220217001', 'X-scope': '*', 'X-Goog-Firebase-Installations-Auth': authToken, 'X-gms_app_id': APP.gmsAppId,
    'X-Firebase-Client': FIREBASE_CLIENT, 'X-Firebase-Client-Log-Type': '1', 'X-app_ver_name': '1', target_ver: '31', sender: APP.gcmSenderId,
  };
  for (let retry = 0; ; retry++) {
    const text = await request(fetchFn, 'https://android.clients.google.com/c2dm/register3', { form, headers: { Authorization: `AidLogin ${androidId}:${securityToken}` } });
    if (!text.includes('Error')) {
      const token = /^token=([^\r\n]+)$/m.exec(text.trim())?.[1];
      if (!token) throw new Error('no-fcm-token');
      return { gcm: { androidId, securityToken }, fcm: { token } };
    }
    if (retry >= 5) throw new Error('gcm-register-failed');
    await sleep(Math.min(8000, 1000 * 2 ** retry));
  }
}

export async function getExpoPushToken(fcmToken, fetchFn = fetch) {
  const j = JSON.parse(await request(fetchFn, 'https://exp.host/--/api/v2/push/getExpoPushToken', {
    json: { type: 'fcm', deviceId: randomUUID(), development: false, appId: APP.packageName, deviceToken: fcmToken, projectId: APP.expoProjectId },
    headers: { Accept: 'application/json' },
  }));
  const token = j?.data?.expoPushToken;
  if (!token) throw new Error('no-expo-token');
  return token;
}

export async function registerWithRustPlus(authToken, expoPushToken, fetchFn = fetch) {
  await request(fetchFn, 'https://companion-rust.facepunch.com:443/api/push/register', { json: { AuthToken: authToken, DeviceId: 'rustplus.js', PushKind: 3, PushToken: expoPushToken } });
}

export function appImportEndpoint(value) {
  let u; try { u = new URL(value); } catch { throw new Error('invalid-app-url'); }
  const host = u.hostname.toLowerCase(), loopback = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host);
  if ((!loopback && u.protocol !== 'https:') || (loopback && !['https:', 'http:'].includes(u.protocol)) || u.username || u.password || u.search || u.hash) throw new Error('invalid-app-url');
  u.pathname = `${u.pathname.replace(/\/+$/, '')}/api/accounts/import`;
  return u.toString();
}

export async function importConfigToApp(appUrl, code, label, config, fetchFn = fetch) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(code)) throw new Error('invalid-import-code');
  await request(fetchFn, appImportEndpoint(appUrl), { json: { label, config }, headers: { Authorization: `Bearer ${code}` } });
}

export async function promptImportCode() {
  if (!stdin.isTTY) throw new Error('import-code-required');
  const rl = createInterface({ input: stdin, output: stdout });
  try { return (await rl.question('OpenRustPlus one-time code: ')).trim(); }
  finally { rl.close(); }
}

// ---------- Steam-Login: vorhandenen Chrome/Edge per DevTools-Schnittstelle steuern ----------
export function findBrowser(env = process.env, platform = process.platform, exists = existsSync) {
  if (env.CHROME_PATH) return env.CHROME_PATH;
  const win = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].filter((k) => env[k]).flatMap((k) => [join(env[k], 'Google', 'Chrome', 'Application', 'chrome.exe'), join(env[k], 'Microsoft', 'Edge', 'Application', 'msedge.exe')]);
  const mac = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'];
  const linux = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge', '/snap/bin/chromium'];
  return (platform === 'win32' ? win : platform === 'darwin' ? mac : linux).find((p) => exists(p)) || null;
}

// Die Rust+-Loginseite meldet das Ergebnis über window.ReactNativeWebView.postMessage. Wir stellen diese Funktion bereit
// (in jedem neuen Dokument, auch nach dem Steam-Redirect) und lesen die Nachricht über eine DevTools-Bindung aus.
export const TOKEN_ORIGIN = new URL(LOGIN_URL).origin;
export const trustedTokenOrigin = (origin) => { try { return new URL(origin).origin === TOKEN_ORIGIN; } catch { return false; } };
export const bridgeScript = (origin = TOKEN_ORIGIN) => `if (location.origin === ${JSON.stringify(origin)}) Object.defineProperty(window, 'ReactNativeWebView', { configurable: true, value: { postMessage: (m) => window.__orpToken(String(m)) } });`;

export async function captureAuthToken({ browser, loginUrl = LOGIN_URL, headless = false, extraFlags = [], timeoutMs = 300000, signal }) {
  signal?.throwIfAborted();
  const dir = mkdtempSync(join(tmpdir(), 'orp-login-'));
  const child = spawn(browser, [`--user-data-dir=${dir}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', ...(headless ? ['--headless=new'] : []), ...extraFlags], { stdio: 'ignore', detached: process.platform !== 'win32', windowsHide: true });
  let ws, timer;
  const removeProfile = () => { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Temp-Ordner bleibt */ } };
  const cleanup = async () => {
    clearTimeout(timer);
    try { ws?.close(); } catch { /* egal */ }
    if (!child.pid) { removeProfile(); return; }
    if (process.platform === 'win32') {
      if (child.exitCode !== null || child.signalCode) { removeProfile(); return; }
      await new Promise((resolve) => {
        const killer = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
        const done = () => resolve(); const fallback = setTimeout(() => { try { child.kill(); } catch { /* already exited */ } done(); }, 5000);
        killer.once('error', () => { clearTimeout(fallback); try { child.kill(); } catch { /* already exited */ } done(); });
        killer.once('exit', () => { clearTimeout(fallback); done(); });
      });
    } else {
      try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch { /* already exited */ } }
      await new Promise((r) => setTimeout(r, 750));
      try { process.kill(-child.pid, 0); process.kill(-child.pid, 'SIGKILL'); } catch { /* process group already exited */ }
    }
    await new Promise((r) => setTimeout(r, 300));
    removeProfile();
  };
  let cancel;
  const aborted = new Promise((_, reject) => { cancel = () => reject(new Error('Login cancelled.')); signal?.addEventListener('abort', cancel, { once: true }); });
  try {
    return await Promise.race([(async () => {
    const spawnFailed = new Promise((_, rej) => child.once('error', (e) => rej(new Error(`browser-start: ${e.message}`))));
    // Chrome schreibt Port und Pfad der DevTools-Verbindung in diese Datei
    const portFile = join(dir, 'DevToolsActivePort');
    let info = null;
    for (let i = 0; i < 150 && !info; i++) {
      signal?.throwIfAborted();
      await Promise.race([new Promise((r) => setTimeout(r, 100)), spawnFailed]);
      try {
        const [rawPort, rawPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/), port = Number(rawPort);
        if (Number.isInteger(port) && port > 0 && port <= 65535 && /^\/devtools\/browser\/[a-f0-9-]+$/i.test(rawPath || '')) info = { port, path: rawPath };
      } catch { /* noch nicht da */ }
    }
    if (!info) throw new Error('browser-timeout');
    signal?.throwIfAborted();
    ws = new WebSocket(`ws://127.0.0.1:${info.port}${info.path}`);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('browser-connect')); });

    let nextId = 0; const pending = new Map(); const listeners = []; const trustedContexts = new Set(); let failLogin;
    const result = new Promise((resolve, reject) => {
      failLogin = reject;
      timer = setTimeout(() => reject(new Error('login-timeout')), timeoutMs);
      listeners.push((m) => {
        if (m.method === 'Runtime.executionContextCreated') {
          const c = m.params?.context; if (c?.id && trustedTokenOrigin(c.origin)) trustedContexts.add(c.id);
        } else if (m.method === 'Runtime.executionContextDestroyed') trustedContexts.delete(m.params?.executionContextId);
        else if (m.method === 'Runtime.executionContextsCleared') trustedContexts.clear();
      });
      listeners.push((m) => {
        if (m.method !== 'Runtime.bindingCalled' || m.params?.name !== '__orpToken' || !trustedContexts.has(m.params?.executionContextId)) return;
        try { const t = JSON.parse(m.params.payload)?.Token; if (typeof t === 'string' && t.length > 8 && t.length < 8192) resolve(t); } catch { /* keine Login-Nachricht */ }
      });
    });
    result.catch(() => {}); // Fehler werden unten über await result gemeldet
    ws.onclose = () => { for (const p of pending.values()) { clearTimeout(p.timer); p.rej(new Error('browser-closed')); } pending.clear(); failLogin(new Error('browser-closed')); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer); if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result); } else listeners.forEach((f) => f(m));
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = ++nextId, timer = setTimeout(() => { pending.delete(id); rej(new Error('browser-command-timeout')); }, 10000);
      pending.set(id, { res, rej, timer });
      try { ws.send(JSON.stringify({ id, method, params, sessionId })); } catch (e) { clearTimeout(timer); pending.delete(id); rej(new Error('browser-connect')); }
    });

    // vorhandenen Tab verwenden (sonst wären es zwei)
    let targetId;
    for (let i = 0; i < 50 && !targetId; i++) {
      const { targetInfos } = await send('Target.getTargets');
      targetId = targetInfos.find((t) => t.type === 'page')?.targetId;
      if (!targetId) await new Promise((r) => setTimeout(r, 100));
    }
    if (!targetId) targetId = (await send('Target.createTarget', { url: 'about:blank' })).targetId;
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Runtime.addBinding', { name: '__orpToken' }, sessionId);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: bridgeScript() }, sessionId);
    await send('Page.navigate', { url: loginUrl }, sessionId);
    return await result;
    })(), aborted]);
  } finally { signal?.removeEventListener('abort', cancel); await cleanup(); }
}

// ---------- Ablauf ----------
const MSG = {
  de: {
    usage: 'Erzeugt rustplus.config.json für OpenRustPlus oder importiert das Konto direkt.\n\n  node rustplus-config.mjs [--app URL] [--code CODE] [--label NAME] [--out Datei] [--force]\n\n  --app    URL deiner OpenRustPlus-Webanwendung (HTTPS erforderlich)\n  --code   kurzlebiger Einmal-Code (ohne --code wird interaktiv gefragt)\n  --label  optionale Kontobezeichnung\n  --out    Konfigurationsdatei zusätzlich lokal speichern\n  --force  vorhandene lokale Datei überschreiben\n\nBrowser: Chrome oder Edge wird automatisch gefunden, sonst Umgebungsvariable CHROME_PATH setzen.',
    node: 'Node.js 22 oder neuer wird benötigt (aktuell: {v}).', exists: '{f} existiert schon. Mit --force überschreiben oder mit --out einen anderen Namen wählen.',
    nobrowser: 'Kein Chrome/Edge gefunden. Setze die Umgebungsvariable CHROME_PATH auf die Programmdatei.',
    s1: '1/4  Registriere bei Google (FCM) …', s2: '2/4  Hole Expo-Token …', s3: '3/4  Der Browser öffnet sich: Melde dich mit dem Steam-Konto an, dessen Rust+ der Bot nutzen soll …',
    s4: '4/4  Melde das Gerät bei Rust+ an …', done: 'Fertig: {f} wurde geschrieben.\n\nNächster Schritt: OpenRustPlus öffnen → Admin → „Konto hinzufügen“ → Inhalt der Datei einfügen.\nDie Datei enthält Zugangsdaten. Gib sie nicht weiter und lösche sie nach dem Import. Unter Windows gelten die Zugriffsrechte des Zielordners.',
    err: 'Fehlgeschlagen: {e}',
    errors: { 'browser-timeout': 'Der Browser hat nicht rechtzeitig gestartet.', 'browser-connect': 'Keine Verbindung zum Browser möglich.', 'browser-closed': 'Der Browser wurde geschlossen, bevor der Login abgeschlossen war.', 'browser-command-timeout': 'Der Browser hat eine Steuerungsanfrage nicht beantwortet.', 'login-timeout': 'Zeitüberschreitung beim Login (5 Minuten).', 'bad-response': 'Unerwartete Antwort von Google.', 'response-too-large': 'Die Antwort eines Dienstes war unerwartet groß.', 'no-installation-token': 'Google hat kein Installations-Token geliefert.', 'no-fcm-token': 'Google hat kein FCM-Token geliefert.', 'gcm-register-failed': 'Die Registrierung bei Google ist mehrfach fehlgeschlagen. Bitte später erneut versuchen.', 'no-expo-token': 'Expo hat kein Push-Token geliefert.', 'file-exists': 'Die Zieldatei existiert bereits. Nutze --force zum Überschreiben.' },
  },
  en: {
    usage: 'Creates rustplus.config.json for OpenRustPlus or imports the account directly.\n\n  node rustplus-config.mjs [--app URL] [--code CODE] [--label NAME] [--out file] [--force]\n\n  --app    OpenRustPlus web app URL (HTTPS required)\n  --code   short-lived one-time code (prompted interactively if omitted)\n  --label  optional account label\n  --out    also save a local config file\n  --force  overwrite an existing local file\n\nBrowser: Chrome or Edge is found automatically, otherwise set the environment variable CHROME_PATH.',
    node: 'Node.js 22 or newer is required (current: {v}).', exists: '{f} already exists. Use --force to overwrite it or --out to choose another name.',
    nobrowser: 'No Chrome/Edge found. Set the environment variable CHROME_PATH to the executable.',
    s1: '1/4  Registering with Google (FCM) …', s2: '2/4  Fetching Expo token …', s3: '3/4  The browser opens: sign in with the Steam account whose Rust+ the bot should use …',
    s4: '4/4  Registering the device with Rust+ …', done: 'Done: {f} was written.\n\nNext step: open OpenRustPlus → Admin → “Add account” → paste the contents of the file.\nThe file contains credentials. Do not share it and delete it after importing. On Windows, access follows the destination folder permissions.',
    err: 'Failed: {e}',
    errors: { 'browser-timeout': 'The browser did not start in time.', 'browser-connect': 'Could not connect to the browser.', 'browser-closed': 'The browser was closed before the login finished.', 'browser-command-timeout': 'The browser did not answer a control request.', 'login-timeout': 'Login timed out (5 minutes).', 'bad-response': 'Unexpected response from Google.', 'response-too-large': 'A service returned an unexpectedly large response.', 'no-installation-token': 'Google returned no installation token.', 'no-fcm-token': 'Google returned no FCM token.', 'gcm-register-failed': 'Registration with Google failed repeatedly. Please try again later.', 'no-expo-token': 'Expo returned no push token.', 'file-exists': 'The target file already exists. Use --force to overwrite it.' },
  },
};

export async function main(argv = process.argv.slice(2), deps = {}) {
  const { fetchFn: rawFetch = fetch, capture = captureAuthToken, log = console.log, env = process.env, signal, cwd = process.cwd() } = deps;
  const fetchFn = (url, options = {}) => rawFetch(url, { ...options, ...(signal ? { signal: options.signal ? AbortSignal.any([signal, options.signal]) : signal } : {}) });
  const sleep = deps.sleep || ((ms) => sleepWithSignal(ms, undefined, { signal }));
  const lang = 'en';
  const M = MSG[lang]; const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  M.errors['invalid-app-url'] = lang === 'de' ? 'Ungültige App-URL. HTTPS ist erforderlich (HTTP nur für localhost).' : 'Invalid app URL. HTTPS is required (HTTP only for localhost).';
  M.errors['invalid-import-code'] = lang === 'de' ? 'Ungültiger Einmal-Code.' : 'Invalid one-time code.';
  M.errors['import-code-required'] = lang === 'de' ? 'Für den direkten Import brauchst du ein interaktives Terminal oder --code.' : 'Direct import needs an interactive terminal or --code.';
  if (argv.includes('--help') || argv.includes('-h')) { log(M.usage); return 0; }
  const appUrl = arg('--app'); let importCode = arg('--code'); const directImport = !!appUrl;
  if (importCode && !appUrl) { log(fmt(M.err, { e: M.usage })); return 1; }
  if (directImport) {
    try { appImportEndpoint(appUrl); } catch (e) { log(fmt(M.err, { e: M.errors[e.message] || e.message })); return 1; }
    if (!importCode) { try { importCode = await promptImportCode(); } catch (e) { log(fmt(M.err, { e: M.errors[e.message] || e.message })); return 1; } }
    if (!/^[A-Za-z0-9_-]{40,50}$/.test(importCode)) { log(fmt(M.err, { e: M.errors['invalid-import-code'] })); return 1; }
  }
  if (argv.includes('--out') && (!arg('--out') || arg('--out').startsWith('-'))) { log(fmt(M.err, { e: M.usage })); return 1; }
  if (!deps.capture && (Number(process.versions.node.split('.')[0]) < 22 || typeof WebSocket !== 'function')) { log(fmt(M.node, { v: process.version })); return 1; }
  const out = resolve(cwd, arg('--out') || 'rustplus.config.json'), saveLocal = !directImport || argv.includes('--out');
  if (saveLocal && existsSync(out) && !argv.includes('--force')) { log(fmt(M.exists, { f: out })); return 1; }
  const browser = deps.capture ? 'test' : findBrowser(env);
  if (!browser) { log(M.nobrowser); return 1; }
  try {
    signal?.throwIfAborted();
    log(M.s1); const fcm = await fcmRegister({ apiKey: env.RUSTPLUS_FIREBASE_API_KEY, fetchFn, sleep });
    log(M.s2); const expo = await getExpoPushToken(fcm.fcm.token, fetchFn);
    signal?.throwIfAborted();
    log(M.s3); const token = await capture({ browser, headless: env.ORP_HEADLESS === '1', loginUrl: LOGIN_URL, signal });
    log(M.s4); await registerWithRustPlus(token, expo, fetchFn);
    const config = { fcm_credentials: fcm, expo_push_token: expo, rustplus_auth_token: token };
    if (directImport) {
      await importConfigToApp(appUrl, importCode, arg('--label') || 'Rust+ account', config, fetchFn);
      if (saveLocal) writeConfigFile(out, `${JSON.stringify(config, null, 2)}\n`, { force: argv.includes('--force') });
      log(`\n${lang === 'de' ? 'Fertig: Das Konto wurde direkt zu OpenRustPlus hinzugefügt. Der Einmal-Code ist verbraucht.' : 'Done: The account was added directly to OpenRustPlus. The one-time code has been consumed.'}${saveLocal ? `\n${fmt(M.done, { f: out })}` : ''}`);
    } else {
      writeConfigFile(out, `${JSON.stringify(config, null, 2)}\n`, { force: argv.includes('--force') });
      log(`\n${fmt(M.done, { f: out })}`);
    }
    return 0;
  } catch (e) {
    log(fmt(M.err, { e: M.errors[e.message] || e.message }));
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
