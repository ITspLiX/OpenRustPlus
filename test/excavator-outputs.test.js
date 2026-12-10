import test from 'node:test';
import assert from 'node:assert/strict';
import {originalMonumentAnchors,originalAnchorWorldPosition} from '../public/monument-anchors.js';
test('both Excavator ore outputs use distinct original bucket positions and rotate with the monument',()=>{
 const prefab={id:1309495556,x:1000,y:2000,rotation:90};
 const result=originalMonumentAnchors({token:'excavator',x:1000,y:2000},[prefab]);
 const outputs=result.points.filter(p=>p.text.startsWith('ORE OUTPUT'));
 assert.equal(outputs.length,2);
 assert.equal(new Set(outputs.map(p=>p.key)).size,2);
 assert.deepEqual(outputs.map(p=>[p.localX,p.localZ]),[[-69.97,21.739998],[62.309998,46.36]]);
 for(const point of outputs){const world=originalAnchorWorldPosition(prefab,point);assert.ok(Math.abs(world.x-(1000+point.localZ))<1e-8);assert.ok(Math.abs(world.y-(2000-point.localX))<1e-8);}
});
