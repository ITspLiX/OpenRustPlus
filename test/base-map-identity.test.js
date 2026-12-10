import test from 'node:test';
import assert from 'node:assert/strict';
import {baseMapMismatch} from '../public/base-map-identity.js';
test('base map identity detects seed, size, wipe and custom map changes without hiding legacy plans',()=>{
  const base={seed:0,mapSize:3500,wipeTime:100,mapName:'Procedural Map'};
  const info={seed:0,mapSize:3500,wipeTime:100,map:'Procedural Map'};
  assert.equal(baseMapMismatch(base,info),false);
  for(const change of [{seed:1},{mapSize:4000},{wipeTime:101},{map:'Custom Map'}])assert.equal(baseMapMismatch(base,{...info,...change}),true);
  assert.equal(baseMapMismatch({mapSize:3500},info),false);
  assert.equal(baseMapMismatch(base,null),false);
});
