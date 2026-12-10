import test from 'node:test';
import assert from 'node:assert/strict';
import { wallOpening, wallPanels, wallBarrierIntervals } from '../public/base-wall-geometry.js';
const piece=(type,extra={})=>({type,x:0,y:0,level:0,rotation:0,...extra});
const area=panels=>panels.reduce((sum,{vertices:v})=>sum+Math.hypot(v[1][0]-v[0][0],v[1][1]-v[0][1])*(v[2][2]-v[1][2]),0);
test('wall geometry leaves actual doorway and window holes and fills closed doors',()=>{
  for(const type of ['doorway','window','door','double-door']){
    const p=piece(type,{open:true}),opening=wallOpening(p);
    assert.ok(Math.abs(area(wallPanels(p))-(1-opening.width*(opening.top-opening.bottom)))<1e-9);
    assert.equal(wallPanels(p).some(face=>face.role==='door'),false);
  }
  for(const type of ['door','double-door'])assert.ok(Math.abs(area(wallPanels(piece(type)))-1)<1e-9);
  assert.equal(area(wallPanels(piece('wall'))),1);
  assert.equal(area(wallPanels(piece('half-wall'))),.56);
});
test('wall geometry rotates and raises every frame consistently',()=>{
  const initial=wallPanels(piece('window')),turned=wallPanels(piece('window',{rotation:1,x:4,y:5,level:2}));
  initial.forEach((panel,i)=>panel.vertices.forEach(([x,y,z],j)=>assert.deepEqual(turned[i].vertices[j],[4+y,5+x,2+z])));
  assert.deepEqual(wallBarrierIntervals(piece('doorway')),[[-.5,-.3],[.3,.5]]);
  assert.deepEqual(wallBarrierIntervals(piece('door')),[[-.5,.5]]);
  assert.deepEqual(wallBarrierIntervals(piece('window')),[[-.5,.5]]);
});
