import test from 'node:test';
import assert from 'node:assert/strict';
import {findBreedingRoutes,calculateBreedingPlan} from '../public/genetics-engine.js';
const plants=[{id:'g',name:'Growth',crop:'Hemp',genes:'GGGGGG'},{id:'y',name:'Yield',crop:'Hemp',genes:'YYYYYY'}];
test('configured surrounding range and repetition flag govern actual searched layouts',()=>{
 const routes=findBreedingRoutes(plants,'GGGYYY',120,2,{minNeighbors:2,withRepetitions:false,stopAtGoal:false});
 assert.ok(routes.length);assert.ok(routes.every(r=>r.neighbors.length===2));
 assert.ok(routes.every(r=>new Set(r.neighbors.map(p=>p.genes)).size===2));
});
test('shared donor order cannot create independently mixed slot outcomes or invented probabilities',()=>{
 const routes=findBreedingRoutes(plants,'GGGYYY',120,4,{minNeighbors:4,enumerateTies:true,allowTies:true,stopAtGoal:false});
 const tied=routes.filter(r=>r.ambiguousSlots.length===6);
 assert.ok(tied.some(r=>r.genes==='GGGGGG'));
 assert.ok(tied.some(r=>r.genes==='YYYYYY'));
 assert.ok(tied.every(r=>r.genes==='GGGGGG'||r.genes==='YYYYYY'));
 assert.ok(tied.every(r=>r.chance===null&&r.orderDependent));
 assert.ok(!routes.some(r=>r.genes==='GGGYYY'));
});
test('custom ranking scores do not alter gene inheritance and respect score threshold',()=>{
 const scores={G:0,Y:2,H:0,W:-1,X:-1};
 const routes=findBreedingRoutes(plants,'GGGYYY',24,2,{geneScores:scores,minimumScore:10});
 assert.ok(routes.length);assert.ok(routes.every(r=>r.score>=10));assert.equal(routes[0].genes,'YYYYYY');assert.equal(routes[0].score,12);
});
test('multigeneration results retain actual source recipes instead of losing them to an input-full pool',()=>{
 const sample=[{id:'a',crop:'Hemp',genes:'GYXGYX'},{id:'b',crop:'Hemp',genes:'YGGXYG'},{id:'c',crop:'Hemp',genes:'XYYGGY'}];
 const plan=calculateBreedingPlan(sample,'GGGYYY',3,2,{nextGenerationPlants:2,resultLimit:12});
 for(const step of plan.slice(1))for(const route of step.routes)for(const p of [route.center,...route.neighbors])if(p.generation)assert.ok(p.sourceRoute && p.generation<step.generation);
});
