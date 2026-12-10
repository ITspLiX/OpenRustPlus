import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeLabState,defaultLabSettings} from '../public/genetics-state.js';
const p={id:'a',name:'Test',crop:'Hemp',genes:'g g g y y y'};
test('a malformed saved record does not erase other valid manual clones or batches',()=>{
 const s=normalizeLabState({plants:[p,null,{...p,id:'b',crop:'Unknown'}],savedPlants:[null,p],savedSets:[null,{id:'batch',plants:[p,null]}],bed:{cells:null},animals:[null]});
 assert.equal(s.plants.length,1);assert.equal(s.plants[0].genes,'GGGYYY');assert.equal(s.savedPlants.length,1);assert.equal(s.savedSets.length,1);assert.equal(s.savedSets[0].plants.length,1);assert.deepEqual(s.bed.cells,[]);assert.deepEqual(s.animals,[]);
});
test('invalid settings recover independently without changing valid zero or false options',()=>{
 const s=normalizeLabState({plants:[p],settings:{workerCount:Infinity,maxNeighbors:99,generations:-3,withRepetitions:false,geneScores:{G:0,Y:NaN,H:-2}},bed:{rows:999,cols:-1,cells:['a','missing']}});
 assert.equal(s.settings.workerCount,1);assert.equal(s.settings.maxNeighbors,8);assert.equal(s.settings.generations,1);assert.equal(s.settings.withRepetitions,false);assert.equal(s.settings.geneScores.G,0);assert.equal(s.settings.geneScores.Y,1);assert.equal(s.settings.geneScores.H,-2);assert.deepEqual(s.bed,{rows:6,cols:1,cells:['a','']});
 assert.deepEqual(normalizeLabState(null).settings,defaultLabSettings());
});
test('duplicate IDs are repaired without discarding distinct clones and recipes are not persisted as actual plants',()=>{
 const s=normalizeLabState({plants:[{...p,sourceRoute:{deep:'tree'}},{...p,genes:'YYYYYY'}]});
 assert.equal(s.plants.length,2);assert.notEqual(s.plants[0].id,s.plants[1].id);assert.equal(s.plants[0].sourceRoute,undefined);
});

test('explicit six-slot goals survive reload while invalid codes are discarded',()=>{
 assert.equal(normalizeLabState({settings:{targetGenes:'GGGYYY'}}).settings.targetGenes,'GGGYYY');
 assert.equal(normalizeLabState({settings:{targetGenes:'invalid'}}).settings.targetGenes,null);
});
