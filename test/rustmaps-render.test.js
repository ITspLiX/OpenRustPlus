import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMapRender, fetchMapRenderImage } from '../src/rustmaps.js';
test('RustMaps render lookup uses matching server seed/size and rejects unrelated images', async () => {
  const options = { key: 'test-key', size: 3500, seed: 123 };
  const data = { size: 3500, seed: 123, rawImageUrl: 'https://rustmaps.com/map.png' };
  const fetchFn = async (url, request) => {
    assert.match(url, /\/v4\/maps\/3500\/123\?staging=false$/);
    assert.equal(request.headers['X-API-Key'], 'test-key'); assert.equal(request.redirect, 'error');
    return { ok: true, json: async () => ({ data }) };
  };
  assert.equal((await fetchMapRender({ ...options, fetchFn })).seed, 123);
  data.seed = 456;
  await assert.rejects(fetchMapRender({ ...options, fetchFn }), /does not match/);
  data.seed = 123; data.rawImageUrl = 'https://foreign.example/map.png';
  await assert.rejects(fetchMapRender({ ...options, fetchFn }), /trusted/);
  await assert.rejects(fetchMapRender({ ...options, key: '' }), /API key/);
});

test('RustMaps image download bounds bytes, rejects unsafe targets and sends no API credentials',async()=>{
  const png=Buffer.from([137,80,78,71,13,10,26,10,0]);
  const fetchFn=async(url,options)=>{assert.equal(options.redirect,'error');assert.equal(options.headers['X-API-Key'],undefined);return new Response(png);};
  const image=await fetchMapRenderImage('https://rustmaps.com/render.png',{fetchFn});
  assert.equal(image.mime,'image/png');assert.deepEqual(image.bytes,png);
  for(const url of ['http://api.rustmaps.com/image','https://user:secret@rustmaps.com/image','https://rustmaps.com:8443/image','https://foreign.example/image'])await assert.rejects(fetchMapRenderImage(url,{fetchFn}),/Untrusted/);
  await assert.rejects(fetchMapRenderImage('https://rustmaps.com/image',{fetchFn:async()=>new Response('<svg/>')}),/Unsupported/);
  await assert.rejects(fetchMapRenderImage('https://rustmaps.com/image',{fetchFn,maxBytes:8}),/too large/);
});
