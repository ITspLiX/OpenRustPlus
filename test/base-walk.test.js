import test from 'node:test';
import assert from 'node:assert/strict';
import { canWalkBetween, nearbyDoor } from '../public/base-walk.js';
test('schematic walking blocks crossing walls and closed doors but allows empty doorways', () => {
  const from = { x: 0, y: -1, level: 0 }, to = { x: 0, y: 1, level: 0 };
  const piece = { type: 'wall', x: 0, y: 0, level: 0, rotation: 0 }, plan = { pieces: [piece] };
  assert.equal(canWalkBetween(plan, from, to), false);
  assert.equal(canWalkBetween(plan, to, from), false);
  assert.equal(canWalkBetween(plan, { ...from, x: 1 }, { ...to, x: 1 }), true);
  piece.type = 'door'; assert.equal(canWalkBetween(plan, from, to), false);
  piece.open = true; assert.equal(canWalkBetween(plan, from, to), true); delete piece.open;
  piece.type = 'doorway'; assert.equal(canWalkBetween(plan, from, to), true);
  piece.type = 'wall'; piece.rotation = 1;
  assert.equal(canWalkBetween(plan, { x: -1, y: 0, level: 0 }, { x: 1, y: 0, level: 0 }), false);
  assert.equal(canWalkBetween(plan, { ...from, level: 1 }, { ...to, level: 1 }), true);
});
test('walking keeps clearance around wall faces and ends, and allows escape from edited walls', () => {
  const plan = { pieces: [{ type: 'wall', x: 0, y: 0, level: 0, rotation: 0 }] };
  const at = (x, y) => ({ x, y, level: 0 });
  assert.equal(canWalkBetween(plan, at(-1, .05), at(1, .05)), false);
  assert.equal(canWalkBetween(plan, at(-1, .2), at(1, .2)), true);
  assert.equal(canWalkBetween(plan, at(.55, -1), at(.55, 1)), false);
  assert.equal(canWalkBetween(plan, at(.7, -1), at(.7, 1)), true);
  assert.equal(canWalkBetween(plan, at(0, .01), at(0, .3)), true);
  assert.equal(canWalkBetween(plan, at(0, .01), at(0, -.3)), false);
  assert.equal(canWalkBetween(plan, at(-.2, 0), at(.2, 0)), false);
});
test('door interaction picks the nearest door on the current floor within reach', () => {
  const near = { id: 'near', type: 'door', x: 1, y: 0, level: 0 };
  const plan = { pieces: [{ id: 'above', type: 'door', x: 0, y: 0, level: 1 }, { id: 'far', type: 'door', x: 5, y: 0, level: 0 }, near] };
  assert.equal(nearbyDoor(plan, { x: 0, y: 0, level: 0 }), near);
  assert.equal(nearbyDoor(plan, { x: -3, y: 0, level: 0 }), null);
  assert.equal(nearbyDoor(plan, null), null);
});

test('open doorways keep frame-post clearance instead of allowing passage through posts',()=>{
  const at=(x,y)=>({x,y,level:0});
  for(const type of ['doorway','door','double-door']){
    const p={type,x:0,y:0,level:0,rotation:0,open:true},plan={pieces:[p]};
    assert.equal(canWalkBetween(plan,at(0,-1),at(0,1)),true);
    assert.equal(canWalkBetween(plan,at(.48,-1),at(.48,1)),false);
    p.rotation=1;
    assert.equal(canWalkBetween(plan,at(-1,0),at(1,0)),true);
    assert.equal(canWalkBetween(plan,at(-1,.48),at(1,.48)),false);
  }
});
