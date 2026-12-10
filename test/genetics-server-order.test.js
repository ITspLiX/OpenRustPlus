import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateCross,findBreedingRoutes,breedingRecipeText,calculateBreedingPlan} from '../public/genetics-engine.js';
const p=genes=>({name:genes,crop:'Hemp',genes});

test('server running maximum: first to reach the tied final weight wins, not first seen gene',()=>{
 const center=p('XXXXXX'),g=p('GGGGGG'),y=p('YYYYYY');
 assert.equal(simulateCross(center,[g,y,y,g]).genes,'YYYYYY');
 assert.equal(simulateCross(center,[y,g,g,y]).genes,'GGGGGG');
 assert.equal(simulateCross(center,[g,g,y,y]).genes,'GGGGGG');
 assert.equal(simulateCross(center,[y,y,g,g]).genes,'YYYYYY');
 assert.equal(simulateCross(center,[g,g,y,y,y]).genes,'YYYYYY');
});

test('order-dependent routes replay exactly using their actual donor order',()=>{
 const routes=findBreedingRoutes([p('GGYYYY'),p('YYGGGG')],'3G3Y',120,4,{minNeighbors:4,allowTies:true,enumerateTies:true,stopAtGoal:false});
 assert.ok(routes.some(r=>r.orderDependent));
 for(const route of routes){assert.equal(simulateCross(route.center,route.neighbors).genes,route.genes);if(route.orderDependent){assert.equal(route.chance,null);assert.match(breedingRecipeText(route),/no verified probability/);}}
 assert.ok(!routes.some(r=>r.genes==='GGGYYY'),'one shared order never splits identical slot vote patterns');
});

test('default search excludes donor-order ties and tie prerequisites stay conditional',()=>{
 const conditional={...p('GGGGGG'),sourceRoute:{orderDependent:true}};
 const routes=findBreedingRoutes([conditional,p('XXXXXX')],'6G',12,2,{stopAtGoal:false});
 assert.ok(routes.length);
 assert.ok(routes.filter(r=>r.neighbors.some(d=>d.sourceRoute)||r.center.sourceRoute).every(r=>r.orderDependent&&r.chance===null));
 const plan=calculateBreedingPlan([p('GGGGGG'),p('YYYYYY')],'3G3Y',2,4,{allowTies:false,stopAtGoal:false});
 assert.ok(plan.every(step=>step.routes.every(r=>r.ambiguousSlots.length===0)));
});
