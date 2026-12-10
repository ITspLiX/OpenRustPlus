import test from 'node:test';
import assert from 'node:assert/strict';
import {findBreedingRoutes,mergeBreedingRoutes,calculateBreedingPlan,calculateBreedingPlanAsync,estimateBreedingLayouts} from '../public/genetics-engine.js';
const plants=[{id:'a',crop:'Hemp',genes:'GYXGYX'},{id:'b',crop:'Hemp',genes:'YGGXYG'},{id:'c',crop:'Hemp',genes:'XYYGGY'},{id:'x',crop:'Hemp',genes:'XXXXXX'}];
const options={stopAtGoal:false,enumerateTies:true,resultLimit:24,nextGenerationPlants:3};
test('1, 2 and 4 partitions yield the same ranked recipes and probabilities',()=>{
 const single=findBreedingRoutes(plants,'GGGYYY',24,3,options);
 for(const count of [2,4]){
  const groups=Array.from({length:count},(_,index)=>findBreedingRoutes(plants,'GGGYYY',24,3,{...options,partitionIndex:index,partitionCount:count}));
  assert.deepEqual(mergeBreedingRoutes(groups,24),single);
 }
});
test('parallel multi-generation coordinator retains the same source recipe trees',async()=>{
 const single=calculateBreedingPlan(plants,'GGGYYY',3,2,options);
 const parallel=await calculateBreedingPlanAsync(plants,'GGGYYY',3,2,options,async spec=>mergeBreedingRoutes([0,1].map(partitionIndex=>findBreedingRoutes(spec.plants,spec.goal,24,spec.maxNeighbors,{...spec.options,partitionIndex,partitionCount:2})),24));
 assert.deepEqual(parallel,single);
});
test('layout estimate accounts for repetitions, crop isolation and the whole worker pool',()=>{
 assert.equal(estimateBreedingLayouts(plants,2,{minNeighbors:2,withRepetitions:false}),5*6);
 assert.equal(estimateBreedingLayouts(plants,2,{minNeighbors:2,withRepetitions:true}),5*10);
 const huge=Array.from({length:24},(_,n)=>({crop:'Hemp',genes:n.toString(5).padStart(6,'0').replace(/[0-4]/g,c=>'GYHWX'[Number(c)])}));
 assert.ok(estimateBreedingLayouts(huge,8)>2000000);
});
test('fractional neighbor limits are normalized before recursion',()=>{
 assert.ok(findBreedingRoutes(plants,'GGGYYY',12,2.7,{minNeighbors:1.5}).every(r=>r.neighbors.length<=2));
});
