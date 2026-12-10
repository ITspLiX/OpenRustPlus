import test from 'node:test';
import assert from 'node:assert/strict';
import {farmingSelection} from '../public/farming-categories.js';
test('farming preferences preserve cleared selections across JSON storage round trips',()=>{
  const saved=JSON.parse(JSON.stringify({res:farmingSelection([])}));
  assert.deepEqual(farmingSelection(saved.res),[]);
  assert.deepEqual(farmingSelection(undefined),['ores']);
  assert.deepEqual(farmingSelection(null),['ores']);
  assert.deepEqual(farmingSelection('ores'),['ores']);
});
test('farming preferences remove live tracking categories, vehicles and duplicate layers',()=>{
  assert.deepEqual(farmingSelection(['players','ores','bear','ores','cargo','vehicle','junkpiles',null]),['ores','bear','junkpiles']);
  assert.deepEqual(farmingSelection(['players','deaths','shops']),[]);
});
