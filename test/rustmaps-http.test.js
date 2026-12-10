import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('dashboard RustMaps lookup matches the active server, caches and falls back without exposing keys', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'orp-rustmaps-http-'));
  process.env.DATA_DIR = directory; process.env.DEMO_MODE = '0';
  const auth = await import('../src/auth.js');
  const { env } = await import('../src/config.js');
  env.rustmapsApiKey = '';
  const { createServer } = await import('../src/server.js');
  auth.addUser('guest', 'test-password-1', 'viewer');
  auth.addUser('owner', 'test-password-2', 'admin');
  const rust = Object.assign(new EventEmitter(), { s: { status: 'connected', serverId: 'server-a', info: { seed: 123, mapSize: 3500, map: 'Procedural Map' } } });
  const settings = { data: { rustmapsApiKey: 'private-test-key' } };
  const server = createServer({ app: { data: {}, save() {} }, rust, heat: {}, settings, pairing: {}, commands: {}, polls: new EventEmitter(), mapjob: new EventEmitter() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const realFetch = globalThis.fetch;
  t.after(async () => { globalThis.fetch = realFetch; await new Promise((resolve) => server.close(resolve)); await rm(directory, { recursive: true, force: true }); });
  let calls = 0, fail = false, switchServer = false;
  globalThis.fetch = async (url, options) => {
    calls++; assert.equal(options.headers['X-API-Key'], env.rustmapsApiKey || 'private-test-key');
    const seed = Number(new URL(url).pathname.split('/').pop());
    if (switchServer) rust.s.serverId = 'server-c';
    if (fail) return { ok: false, status: 429 };
    return { ok: true, json: async () => ({ data: { seed, size: 3500, rawImageUrl: 'https://rustmaps.com/render.png' } }) };
  };
  const origin = `http://127.0.0.1:${server.address().port}`;
  const token = auth.makeToken({ username: 'guest' });
  const request = () => realFetch(origin + '/api/map-render', { headers: { Cookie: `orp=${token}` } });
  assert.equal((await realFetch(origin + '/api/map-render')).status, 401);
  const initialResponse = await request();
  assert.equal(initialResponse.headers.get('cache-control'), 'private, no-store');
  let result = await initialResponse.json();
  assert.equal(result.source, 'rustmaps'); assert.equal(result.seed, 123);
  assert.equal(JSON.stringify(result).includes('private-test-key'), false);
  await request(); assert.equal(calls, 1);
  rust.s.serverId = 'server-b'; rust.s.info.seed = 456;
  result = await (await request()).json(); assert.equal(result.seed, 456); assert.equal(calls, 2);
  settings.data.rustmapsApiKey = '';
  assert.equal((await (await request()).json()).source, 'rustplus'); assert.equal(calls, 2);
  settings.data.rustmapsApiKey = 'private-test-key'; rust.s.info.seed = 789; fail = true;
  assert.equal((await (await request()).json()).source, 'rustplus');
  await request(); assert.equal(calls, 3);
  fail = false; switchServer = true; rust.s.info.seed = 999;
  assert.equal((await (await request()).json()).source, 'rustplus');
  rust.s.info.map = 'Custom Map';
  assert.equal((await (await request()).json()).source, 'rustplus');
  switchServer = false; rust.s.info.map = 'Procedural Map'; rust.s.info.seed = 111;
  env.rustmapsApiKey = 'private-environment-key'; settings.data.rustmapsApiKey = '';
  assert.equal((await (await request()).json()).source, 'rustmaps');
  const adminSettings = await (await realFetch(origin + '/api/settings', { headers: { Cookie: `orp=${auth.makeToken({ username: 'owner' })}` } })).json();
  assert.equal(adminSettings.rustmapsKeyFromEnvironment, true);
  assert.equal(adminSettings.rustmapsKeySet, true);
  assert.equal(JSON.stringify(adminSettings).includes('private-environment-key'), false);

  // Keep a real HTTP lookup in flight while the shared info object changes.
  let release, entered;
  let started = new Promise((resolve) => { entered = resolve; });
  let blocked = new Promise((resolve) => { release = resolve; });
  const held = new Set([222, 444]);
  globalThis.fetch = async (url) => {
    calls++;
    const seed = Number(new URL(url).pathname.split('/').pop());
    if (held.has(seed)) { entered(); await blocked; }
    return { ok: true, json: async () => ({ data: { seed, size: 3500, rawImageUrl: 'https://rustmaps.com/render.png' } }) };
  };
  rust.s.info.seed = 222;
  const previousCalls = calls;
  const oldRequest = request(); await started;
  const sameServerRequest = request();
  // Allow the second HTTP request to reach the pending lookup before releasing it.
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(calls, previousCalls + 1);
  rust.s.info.seed = 333; // Mutate in place, rather than replacing info.
  const current = await (await request()).json(); assert.equal(current.seed, 333);
  release();
  assert.equal((await (await oldRequest).json()).source, 'rustplus');
  assert.equal((await (await sameServerRequest).json()).source, 'rustplus');
  const afterSwitch = calls;
  assert.equal((await (await request()).json()).seed, 333); assert.equal(calls, afterSwitch);

  started = new Promise((resolve) => { entered = resolve; });
  blocked = new Promise((resolve) => { release = resolve; });
  rust.s.info.seed = 444;
  const changedMap = request(); await started;
  rust.s.info.map = 'Custom Map'; release();
  assert.equal((await (await changedMap).json()).source, 'rustplus');
  rust.s.info.map='Procedural Map';rust.s.info.seed=555;
  let images=0,releaseImage,enteredImage;
  const imageStarted=new Promise(resolve=>{enteredImage=resolve;});
  const imageBlocked=new Promise(resolve=>{releaseImage=resolve;});
  const png=Buffer.from([137,80,78,71,13,10,26,10,0]);
  globalThis.fetch=async(url,options)=>{
    if(url==='https://rustmaps.com/render.png'){
      images++;assert.equal(options.headers['X-API-Key'],undefined);
      if(images===2){enteredImage();await imageBlocked;}
      return new Response(png);
    }
    const seed=Number(new URL(url).pathname.split('/').pop());
    return {ok:true,json:async()=>({data:{seed,size:3500,rawImageUrl:'https://rustmaps.com/render.png'}})};
  };
  const imageRequest=()=>realFetch(origin+'/api/map-render/image',{headers:{Cookie:`orp=${token}`}});
  assert.equal((await realFetch(origin+'/api/map-render/image')).status,401);
  const image=await imageRequest();assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');
  assert.equal(image.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),png);
  await imageRequest();assert.equal(images,1);
  rust.s.info.seed=666;const staleImage=imageRequest();await imageStarted;
  rust.s.info.seed=777;releaseImage();assert.equal((await staleImage).status,409);
  const adminCookie = `orp=${auth.makeToken({ username: 'owner' })}`;
  const checked = await realFetch(origin + '/api/rustmaps/check', { method: 'POST', headers: { Cookie: adminCookie } });
  assert.equal(checked.status, 200);
  assert.deepEqual(await checked.json(), { ok: true, size: 3500, seed: 777 });
});
