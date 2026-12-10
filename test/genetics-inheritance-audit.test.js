import test from 'node:test';import assert from 'node:assert/strict';import {explainCross,simulateCross,findBreedingRoutes} from '../public/genetics-engine.js';
const plant=genes=>({crop:'Hemp',genes});
test('Facepunch example: two matching positive donors replace a negative center gene, per slot',()=>{
 const center=plant('WWWWWW'),donors=[plant('GGGGGG'),plant('GGGGGG')];assert.equal(simulateCross(center,donors).genes,'GGGGGG');const rows=explainCross(center,donors);assert.equal(rows.length,6);assert.equal(rows[0].votes.G,1.2);assert.equal(rows[0].centerWeight,1);assert.equal(rows[0].ambiguous,false);
});
test('center threshold is strict and different genes never pool votes',()=>{
 assert.equal(simulateCross(plant('XXXXXX'),[plant('GGGGGG'),plant('YYYYYY')]).genes,'XXXXXX');assert.equal(simulateCross(plant('XXXXXX'),[plant('WWWWWW')]).genes,'XXXXXX');assert.equal(simulateCross(plant('GGGGGG'),[plant('YYYYYY')]).genes,'GGGGGG');assert.equal(simulateCross(plant('GGGGGG'),[plant('WWWWWW')]).genes,'WWWWWW');
});
test('Float32 3.0 red/green ties use one server order and conservative search excludes them',()=>{
 const center=plant('HHHHHH'),donors=[...Array.from({length:5},()=>plant('GGGGGG')),...Array.from({length:3},()=>plant('WWWWWW'))];const row=explainCross(center,donors)[0];assert.equal(row.votes.G,3);assert.equal(row.votes.W,3);assert.deepEqual(row.outcomes,['G']);assert.equal(row.ambiguous,true);
 assert.equal(simulateCross(center,[...donors].reverse()).genes,'WWWWWW');
 const pool=[plant('GGGGGG'),plant('YYYYYY')];const certain=findBreedingRoutes(pool,'3G3Y',120,4,{minNeighbors:4,enumerateTies:true,allowTies:false,stopAtGoal:false});assert.ok(certain.length);assert.ok(certain.every(route=>route.ambiguousSlots.length===0));const experimental=findBreedingRoutes(pool,'3G3Y',120,4,{minNeighbors:4,enumerateTies:true,allowTies:true,stopAtGoal:false});assert.ok(experimental.some(route=>route.ambiguousSlots.length>0));
});
