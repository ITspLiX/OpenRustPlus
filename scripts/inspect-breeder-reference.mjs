import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import WebSocket from 'ws';
import { findBrowser } from '../public/tools/rustplus-config.mjs';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const root = path.resolve(import.meta.dirname, '..'), temp = await mkdtemp(path.join(tmpdir(), 'orp-dashboard-qa-'));
const listener = net.createServer(); await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
const port = listener.address().port; await new Promise((resolve) => listener.close(resolve));
const origin = `http://127.0.0.1:${port}`, password = 'temporary-ui-check-password';
const app = spawn(process.execPath, ['src/index.js'], { cwd: root, windowsHide: true, env: { ...process.env, DATA_DIR: path.join(temp, 'data'), PORT: String(port), HOST: '127.0.0.1', DEMO_MODE: '1', ADMIN_PASSWORD: password, COOKIE_SECURE: '0', PUBLIC_URL: origin }, stdio: ['ignore', 'pipe', 'pipe'] });
let appLog = ''; app.stdout.on('data', (b) => { appLog += b; }); app.stderr.on('data', (b) => { appLog += b; });
let chrome, socket, sequence = 0; const pending = new Map(), errors = [];
const waitFor = async (fn, label, timeout = 30000) => { const end = Date.now() + timeout; while (Date.now() < end) { try { const value = await fn(); if (value) return value; } catch {} await pause(100); } throw new Error(`Timed out: ${label}`); };
try {
  await waitFor(async () => (await fetch(origin + '/health')).ok, 'demo server');
  let debug = '';
  chrome = spawn(findBrowser(), ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${path.join(temp, 'chrome')}`, '--window-size=1360,1000', 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.stderr.on('data', (b) => { debug += b; });
  const debugPort = await waitFor(() => /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(debug)?.[1], 'headless Chrome');
  const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(origin)}`, { method: 'PUT' })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  socket.on('message', (raw) => {
    const message = JSON.parse(raw);
    if (message.id) { const entry = pending.get(message.id); pending.delete(message.id); if (message.error) entry?.reject(new Error(message.error.message)); else entry?.resolve(message.result); }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => { const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text); return result.result?.value; };
  const navigate = async (url, ready) => { await send('Page.navigate', { url }); await waitFor(() => evaluate(ready), url); };
  await send('Runtime.enable'); await send('Page.enable');
  await waitFor(() => evaluate(`location.origin === ${JSON.stringify(origin)} && document.readyState === 'complete'`), 'initial page');
  await navigate('https://rustbreeder.com/', 'document.body.innerText.length > 500');
  await pause(1500);
  console.log(await evaluate('document.body.innerText'));
  console.log('CONTROLS', await evaluate('[...document.querySelectorAll("input,select,button")].map(e=>({tag:e.tagName,text:e.innerText,placeholder:e.placeholder,type:e.type,value:e.value})).slice(0,90)'));
  await writeFile(path.resolve('../Versions/rustbreeder-inspect.png'), Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await send('Browser.close').catch(()=>{});
} catch (error) { console.error(appLog.slice(-1500)); throw error; }
finally {
  socket?.close(); app.kill(); chrome?.kill(); await pause(700);
  if (temp.startsWith(path.join(tmpdir(), 'orp-dashboard-qa-'))) await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}

