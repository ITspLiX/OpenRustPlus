import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarkerSmoother } from '../public/map-marker-motion.js';

test('cargo marker interpolates between received positions over the observed poll interval', () => {
  const smoother = createMarkerSmoother();
  smoother.update([{ id: 7, type: 'cargo', x: 10, y: 20 }], 1000);
  smoother.update([{ id: 7, type: 'cargo', x: 40, y: 50 }], 4000);
  const middle = smoother.frame(5500);
  assert.equal(middle.moving, true);
  assert.ok(middle.positions.get('7').x > 10 && middle.positions.get('7').x < 40);
  assert.ok(middle.positions.get('7').y > 20 && middle.positions.get('7').y < 50);
  const end = smoother.frame(7000);
  assert.equal(end.moving, false);
  assert.deepEqual({ x: end.positions.get('7').x, y: end.positions.get('7').y }, { x: 40, y: 50 });
});

test('new cargo updates retarget from the current interpolated location', () => {
  const smoother = createMarkerSmoother();
  smoother.update([{ id: 1, type: 'cargo', x: 0, y: 0 }], 1000);
  smoother.update([{ id: 1, type: 'cargo', x: 10, y: 10 }], 4000);
  const beforeRetarget = smoother.frame(5000).positions.get('1');
  smoother.update([{ id: 1, type: 'cargo', x: 30, y: 20 }], 7000, 5000);
  const retarget = smoother.frame(7000).positions.get('1');
  assert.deepEqual({ x: retarget.x, y: retarget.y }, { x: beforeRetarget.x, y: beforeRetarget.y });
  assert.equal(retarget.moving, true);
});

test('patrol and CH-47 markers interpolate using the same snapshot timing', () => {
  const smoother = createMarkerSmoother();
  smoother.update([{ id: 1, type: 'heli', x: 0, y: 0 }, { id: 2, type: 'ch47', x: 3, y: 4 }], 1000);
  smoother.update([{ id: 1, type: 'heli', x: 20, y: 10 }, { id: 2, type: 'ch47', x: 15, y: 14 }], 4000);
  const frame = smoother.frame(5000);
  assert.equal(frame.moving, true);
  assert.ok(frame.positions.get('1').x > 0 && frame.positions.get('1').x < 20);
  assert.ok(frame.positions.get('2').x > 3 && frame.positions.get('2').x < 15);
});

test('non-moving map events are not interpolated', () => {
  const smoother = createMarkerSmoother();
  smoother.update([{ id: 1, type: 'crate', x: 0, y: 0 }, { id: 2, type: 'cargo', x: 4, y: 6 }], 1000);
  const result = smoother.update([{ id: 1, type: 'crate', x: 50, y: 50 }, { id: 2, type: 'cargo', x: 4, y: 6 }], 4000);
  assert.equal(result.positions.has('1'), false);
  assert.equal(result.positions.get('2').x, 4);
  assert.equal(result.moving, false);
});

test('steady cargo and helicopter motion does not ease to a stop at every snapshot',()=>{
 const smoother=createMarkerSmoother();smoother.update([{id:1,type:'cargo',x:0,y:0}],1000);smoother.update([{id:1,type:'cargo',x:30,y:0}],4000);
 const x=at=>smoother.frame(at).positions.get('1').x;
 assert.equal(x(5000)-x(4500),5);assert.equal(x(6500)-x(6000),5);
 smoother.update([{id:1,type:'cargo',x:60,y:0}],7000);assert.equal(x(7500)-x(7000),5);
 assert.equal(x(12000),60,'stale snapshots do not extrapolate beyond a confirmed position');
});
