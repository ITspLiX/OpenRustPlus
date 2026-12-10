import test from 'node:test';
import assert from 'node:assert/strict';
import {originalMonumentAnchors,originalAnchorWorldPosition} from '../public/monument-anchors.js';

test('Airfield buildings use nine source objects from the exact airfield prefab variant',()=>{
 const site={token:'airfield_1_display_name',x:1234,y:2100},prefab={id:2720666271,x:1234,y:2100,rotation:0};
 const found=originalMonumentAnchors(site,[prefab]);
 assert.equal(found.points.length,9);
 assert.deepEqual(found.points.filter(p=>p.text==='HANGAR').map(p=>p.sourceObjectId),[2352,8918,3409]);
 const room=found.points.find(p=>p.text==='RED CARD ROOM');
 assert.equal(room.sourceObjectId,4521);
 assert.ok(Math.abs(room.localX-45.263)<.001&&Math.abs(room.localZ+31.014)<.001);
 assert.equal(originalMonumentAnchors(site,[{...prefab,id:3965959566}]),null,'military base variant cannot supply Airfield labels');
 const tower=found.points.find(p=>p.sourceObjectId===2486);
 const rotated=originalAnchorWorldPosition({...prefab,rotation:90},tower);
 assert.ok(Math.abs(rotated.x-(prefab.x+62))<1e-8);
 assert.ok(Math.abs(rotated.y-(prefab.y+109.5))<1e-8);
});
