import test from 'node:test';
import assert from 'node:assert/strict';
import {fitPerspectiveCamera,projectPerspective,unprojectPerspective} from '../public/base-perspective.js';
test('perspective picking round trips across camera angles, floor levels, zoom and pan',()=>{
  const pieces=[{x:-4,y:-3,level:0},{x:4,y:5,level:3}];
  for(const azimuth of [0,37,90,180,271,360])for(const elevation of [15,35,75])for(const zoom of [.55,1,2.5]){
    const camera=fitPerspectiveCamera(900,600,pieces,{azimuth,elevation,zoom,offsetX:41,offsetY:-19});
    for(const [x,y,level] of [[0,0,0],[3,-2,1],[-4,5,3]]){
      const screen=projectPerspective(x,y,level,camera),world=unprojectPerspective(screen.x,screen.y,level,camera);
      assert.equal(screen.visible,true);assert.ok(world);
      assert.ok(Math.abs(world.x-x)<1e-9);assert.ok(Math.abs(world.y-y)<1e-9);
    }
  }
});
test('perspective fitting handles empty and tall builds and keeps nearer objects larger',()=>{
  for(const pieces of [[],[{x:24,y:24,level:8},{x:-24,y:-24,level:-2}]]){
    const camera=fitPerspectiveCamera(360,900,pieces);
    for(const p of pieces){const screen=projectPerspective(p.x,p.y,p.level,camera);assert.ok(screen.visible);assert.ok(screen.x>0&&screen.x<360);assert.ok(screen.y>0&&screen.y<900);}
  }
  const camera=fitPerspectiveCamera(900,600,[]),project=(distance)=>{
    const p=camera.target.map((n,i)=>n-camera.forward[i]*distance);
    return projectPerspective(p[0]+camera.right[0],p[1]+camera.right[1],p[2]/.82,camera).x-camera.centerX;
  };
  assert.ok(project(5)>project(-5));
  assert.equal(unprojectPerspective(camera.centerX,-1e6,0,camera),null);
});
