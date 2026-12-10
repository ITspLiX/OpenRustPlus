import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {drawMapEventMarker,MAP_ICON_TYPES} from '../public/map-event-icons.js';
test('original map artwork matches exported game sprite dimensions and hashes',()=>{
 const base=new URL('../public/assets/map-icons/',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',base)));
 assert.equal(manifest.icons.length,7);assert.match(manifest.method,/Original UI Image sprite reference/);
 for(const icon of manifest.icons){const bytes=fs.readFileSync(new URL(icon.file,base));assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),icon.width);assert.equal(bytes.readUInt32BE(20),icon.height);assert.equal(createHash('sha256').update(bytes).digest('hex'),icon.sha256);}
 assert.deepEqual(manifest.icons.map(x=>x.type).sort(),[...MAP_ICON_TYPES].sort());
});
test('original helicopter layers use prefab offsets and crate/cargo use actual images',()=>{
 const sprites=new Map(MAP_ICON_TYPES.map(type=>[type,{type}]));
 for(const type of ['ch47','heli','cargo','crate']){
  const calls=[],ctx=new Proxy({},{get:(_,key)=>(...args)=>calls.push([key,...args]),set:()=>true});
  assert.equal(drawMapEventMarker(ctx,type,120,80,38,sprites),true);
  const draws=calls.filter(x=>x[0]==='drawImage');assert.equal(draws.length,type==='ch47'?3:type==='heli'?2:1);assert.equal(draws[0][1],sprites.get(type));assert.equal(calls.at(-1)[0],'restore');
  if(type==='ch47'){assert.equal(draws[1][3],-304);assert.equal(draws[2][3],61);}
 }
 assert.equal(drawMapEventMarker({},'unknown',0,0,36,sprites),false);assert.equal(drawMapEventMarker({},'ch47',0,0,36,new Map()),false);
});
