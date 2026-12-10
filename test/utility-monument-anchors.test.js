import test from 'node:test';
import assert from 'node:assert/strict';
import {originalMonumentAnchors} from '../public/monument-anchors.js';
test('Power Plant and Water Treatment utility objects stay tied to their own prefab variant',()=>{
 for(const [token,id,count] of [['powerplant',158704173,7],['watertreatment',3422899798,12]]){
  const site={token,x:1000,y:2000},prefab={id,x:1000,y:2000,rotation:270};
  const entry=originalMonumentAnchors(site,[prefab]);assert.equal(entry.points.length,count);
  assert.ok(entry.points.some(p=>p.text==='TRAIN TUNNEL'&&p.sourceObject==='corridor_train_tunnel_entrance_b'));
  assert.ok(entry.points.some(p=>p.text==='GENERATOR'));
  assert.equal(new Set(entry.points.map(p=>p.key)).size,count);
  assert.equal(originalMonumentAnchors(site,[{...prefab,id:id===158704173?3422899798:158704173}]),null);
 }
 const water=originalMonumentAnchors({token:'watertreatment',x:0,y:0},[{id:3422899798,x:0,y:0,rotation:0}]);
 assert.equal(water.points.filter(p=>p.text==='SEWAGE TANK').length,4);
 assert.equal(water.points.filter(p=>p.text==='BROKEN TANK').length,3);
});
