import test from 'node:test';
import assert from 'node:assert/strict';
import {originalMonumentAnchors,originalAnchorWorldPosition} from '../public/monument-anchors.js';
import {findCalloutOverride,calloutSiteKey} from '../public/callout-identity.js';

test('Train Yard perspective-guide labels use eleven physical objects instead of image-normalized positions',()=>{
 const site={token:'train_yard_display_name',x:1750,y:3140},prefab={id:4273840478,x:1750,y:3140,rotation:0};
 const result=originalMonumentAnchors(site,[prefab]);assert.equal(result.points.length,11);
 const close=result.points.find(p=>p.text==='BIG YELLOW · CLOSE'),far=result.points.find(p=>p.text==='BIG YELLOW · FAR');
 assert.equal(close.sourceObjectId,8946);assert.equal(far.sourceObjectId,9548);
 assert.ok(Math.abs(close.localX+1.75)<1e-6&&Math.abs(close.localZ)<1e-6);
 assert.ok(Math.abs(far.localX-25.686)<.001&&Math.abs(far.localZ+32.775)<.001);
 assert.equal(result.points.find(p=>p.text==='REFINERY ROOM').sourceObjectId,8150);
 assert.equal(result.points.find(p=>p.text==='MAIN BUILDING').sourceObjectId,3658);
 assert.equal(result.points.find(p=>p.text==='SWITCH TOWER').sourceObjectId,8912);
 assert.ok(result.points.every(p=>p.sourceObjectId));
 for(const yaw of [0,90,180,311.5323486328125])for(const point of result.points){
  const world=originalAnchorWorldPosition({...prefab,rotation:yaw},point);
  assert.ok(Math.abs(Math.hypot(world.x-prefab.x,world.y-prefab.y)-Math.hypot(point.localX,point.localZ))<1e-9);
 }
});

test('renamed source labels preserve the old calibration key and repeated instances remain separate',()=>{
 const site={token:'train_yard_display_name',x:100,y:200},prefab={id:4273840478,x:100,y:200,rotation:0};
 const point=originalMonumentAnchors(site,[prefab]).points.find(p=>p.sourceObjectId===6685);
 assert.equal(point.key,'coaling_tower:-8.000:42.755');
 const saved={token:site.token,label:point.key,siteKey:calloutSiteKey(site),x:91,y:242};
 assert.equal(findCalloutOverride([saved],site,point.key,[site]),saved);
 const other={...site,x:1000};assert.equal(findCalloutOverride([saved],other,point.key,[site,other]),undefined);
});
