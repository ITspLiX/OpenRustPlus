import test from 'node:test';import assert from 'node:assert/strict';import {LAUNCH_SITE_ANCHORS} from '../public/launch-site-anchor-data.js';import {LAUNCH_SITE_CALLOUTS,launchSiteCalloutWorldPosition,launchSiteReferenceLocal} from '../public/map-callouts.js';import {originalAnchorWorldPosition} from '../public/monument-anchors.js';
test('Launch west tower and adjacent warehouse use separate original physical anchors',()=>{
 const tower=LAUNCH_SITE_ANCHORS.find(x=>x.text==='MAIN\nTOWER'),building=LAUNCH_SITE_ANCHORS.find(x=>x.text==='TOWER\nBUILDING');
 assert.equal(tower.sourceObjectId,10630);assert.equal(building.sourceObjectId,31512);
 assert.equal(tower.localZ,99);assert.equal(building.localZ,87);
 assert.ok(Math.abs(tower.localX-building.localX)<1);
 assert.equal(LAUNCH_SITE_ANCHORS.length,25);
});
test('Launch Site original buildings rotate around the actual prefab origin, without global guide offset',()=>{
 for(const yaw of [0,90,180,241.8084259033203])for(const anchor of LAUNCH_SITE_ANCHORS){const point=LAUNCH_SITE_CALLOUTS.find(x=>x.text===anchor.text);assert.ok(point,anchor.text);const prefab={x:2111.3152618408203,y:776.716064453125,rotation:yaw};assert.deepEqual(launchSiteCalloutWorldPosition(prefab,point),originalAnchorWorldPosition(prefab,anchor));}
});
test('Launch Site reference registration uses surveyed double/triple silo groups',()=>{
 for(const text of ['DOUBLE SILOS','TRIPLE SILOS']){const p=LAUNCH_SITE_CALLOUTS.find(x=>x.text===text),a=LAUNCH_SITE_ANCHORS.find(x=>x.text===text),r=launchSiteReferenceLocal(p);assert.ok(Math.hypot(a.localX-r.localX,a.localZ-r.localZ)<.01);}
 const east=LAUNCH_SITE_ANCHORS.find(x=>x.text==='EAST\nSINGLE SILO');assert.equal(east.sourceObjectId,5028);assert.equal(east.localX,126.875);assert.equal(east.localZ,-120.5);
});

test('Launch entrances and Green Room use identifiable scene objects, not the reference registration',()=>{
 for(const [text,id,x,z] of [['WEST\nENTRANCE',10432,264.5,58.875],['EAST\nENTRANCE',12532,264.5,-91.75],['GREEN ROOM',31041,94.25999450683594,98.12999725341797]]){
  const anchor=LAUNCH_SITE_ANCHORS.find(a=>a.text===text),point=LAUNCH_SITE_CALLOUTS.find(a=>a.text===text);
  assert.equal(anchor.sourceObjectId,id);assert.equal(point.sourceObjectId,id);assert.equal(anchor.localX,x);assert.equal(anchor.localZ,z);
  const world=launchSiteCalloutWorldPosition({x:1000,y:2000,rotation:90},point);assert.deepEqual(world,originalAnchorWorldPosition({x:1000,y:2000,rotation:90},anchor));
 }
 const west=LAUNCH_SITE_CALLOUTS.find(a=>a.text==='WEST\nSINGLE SILO');assert.equal(west.sourceObject,undefined,'Unidentified silo must not be presented as a surveyed object');
});
