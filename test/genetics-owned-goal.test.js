import test from 'node:test';
import assert from 'node:assert/strict';
import {matchingGoalPlants,findBreedingRoutes,calculateBreedingPlan} from '../public/genetics-engine.js';
const plants=['GGGYYY','YYYYYY','HYYGGY'].map((genes,i)=>({id:String(i),name:'Clone '+i,crop:'Hemp',genes}));
test('owned goals compare counts for presets and slot order for explicit codes',()=>{
 assert.equal(matchingGoalPlants(plants,'3G3Y').length,1);
 assert.equal(matchingGoalPlants(plants,'GGYYYG',{targetGenes:'GGYYYG'}).length,0);
 assert.equal(matchingGoalPlants(plants,'GGGYYY',{targetGenes:'GGGYYY'}).length,1);
});
test('new recipes never reproduce source genotypes when existing clones are excluded',()=>{
 const routes=findBreedingRoutes(plants,'6G',120,3,{excludeExisting:true,allowTies:false});
 assert.ok(routes.length);
 for(const r of routes)assert.ok(!plants.some(p=>p.crop===r.center.crop&&p.genes===r.genes));
 const plan=calculateBreedingPlan(plants,'6G',2,3,{excludeExisting:true});
 for(const step of plan)for(const r of step.routes)assert.ok(!plants.some(p=>p.genes===r.genes));
});
test('an exact custom goal cannot label a different permutation as exact',()=>{
 const routes=findBreedingRoutes(plants,'GGYYYG',120,3,{targetGenes:'GGYYYG'});
 assert.ok(routes.length);
 for(const r of routes){assert.equal(r.exact,r.genes==='GGYYYG');assert.equal(r.goalMatches,[...r.genes].filter((g,i)=>g==='GGYYYG'[i]).length);}
});

test('final suggestions must improve goal fit for their crop and retain their prerequisites', async () => {
 const {improvedBreedingResults}=await import('../public/genetics-engine.js');
 const inputs=[{crop:'Hemp',genes:'GGGYYH'},{crop:'Corn',genes:'GGYYYY'}];
 const weaker={center:{crop:'Hemp'},goalMatches:4};
 const equal={center:{crop:'Hemp'},goalMatches:5};
 const improved={center:{crop:'Hemp',sourceRoute:weaker},goalMatches:6};
 const corn={center:{crop:'Corn'},goalMatches:5};
 assert.deepEqual(improvedBreedingResults([{routes:[weaker,equal,improved,corn]}],inputs,'3G3Y'),[{routes:[improved]}]);
});
