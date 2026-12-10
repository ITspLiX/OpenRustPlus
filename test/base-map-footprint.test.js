import test from 'node:test';
import assert from 'node:assert/strict';
import { baseMapFootprint } from '../public/base-map-footprint.js';

test('base map footprint anchors 3 m cells with north-up world coordinates', () => {
  const base = { x: 100, y: 200, plan: { pieces: [{type:'foundation',x:1,y:2,level:0,rotation:0}] } };
  assert.deepEqual(baseMapFootprint(base), [[[101.5,195.5],[104.5,195.5],[104.5,192.5],[101.5,192.5]]]);
  const moved = baseMapFootprint({...base,x:110,y:180});
  assert.deepEqual(moved[0], baseMapFootprint(base)[0].map(([x,y])=>[x+10,y-20]));
});
test('base footprint rotates triangles and excludes upper floors and deployables', () => {
  const piece={type:'triangle-foundation',x:0,y:0,level:0,rotation:0};
  const base={x:0,y:0,plan:{pieces:[piece,{...piece,level:1},{...piece,type:'floor'},{...piece,type:'tool-cupboard'}]}};
  assert.equal(baseMapFootprint(base).length,1); assert.equal(baseMapFootprint(base)[0].length,3);
  const turned=baseMapFootprint({...base,plan:{pieces:[{...piece,rotation:1}]}})[0];
  assert.deepEqual(turned,baseMapFootprint(base)[0].map(([x,y])=>[y,-x]));
  assert.deepEqual(baseMapFootprint({x:1,y:2}),[]); assert.deepEqual(baseMapFootprint({x:NaN,y:2}),[]);
});

test('map heading rotates the whole footprint clockwise around its anchor', () => {
  const base={x:100,y:200,plan:{pieces:[{type:'foundation',x:2,y:0,level:0,rotation:0}]}};
  const initial=baseMapFootprint(base)[0], rotated=baseMapFootprint({...base,mapHeading:90})[0];
  initial.forEach(([x,y],i)=>{
    assert.ok(Math.abs(rotated[i][0]-(100+y-200))<1e-9);
    assert.ok(Math.abs(rotated[i][1]-(200-(x-100)))<1e-9);
  });
  const diagonal=baseMapFootprint({...base,mapHeading:37.5})[0];
  initial.forEach(([x,y],i)=>assert.ok(Math.abs(Math.hypot(x-100,y-200)-Math.hypot(diagonal[i][0]-100,diagonal[i][1]-200))<1e-9));
});
