import test from 'node:test';
import assert from 'node:assert/strict';
import {PLANT_GENE_WEIGHTS,PLANT_CROPS,PLANT_GENE_PROVENANCE} from '../public/plant-gene-profile.js';
import {simulateCross,explainCross,findBreedingRoutes,parsePlantImport} from '../public/genetics-engine.js';

test('all fourteen crop prefabs share the traced original Float32 gene profile',()=>{
 assert.equal(PLANT_CROPS.length,14);
 assert.equal(new Set(PLANT_CROPS.map(c=>c.prefabId)).size,14);
 assert.equal(PLANT_GENE_PROVENANCE.asset,'generic.genes');
 assert.equal(PLANT_GENE_PROVENANCE.assetPathId,'-5415070584644136058');
 assert.equal(PLANT_GENE_PROVENANCE.objectSha256,'8e4c991e4c4ebdbce798955326990925122861ae94818e24df79bb756383a343');
 assert.equal(PLANT_CROPS.find(c=>c.name==='Hemp').propertyId,'1933682994537376528','Unity Int64 IDs must not round through JSON numbers');
 assert.deepEqual(PLANT_GENE_WEIGHTS,{X:1,W:1,G:Math.fround(.6),Y:Math.fround(.6),H:Math.fround(.6)});
 for(const {name:crop} of PLANT_CROPS){
  assert.equal(simulateCross({crop,genes:'XXXXXX'},[{crop,genes:'GYHGYH'},{crop,genes:'GYHGYH'}]).genes,'GYHGYH');
  assert.equal(explainCross({crop,genes:'GGGGGG'},[{crop,genes:'YYYYYY'}])[0].centerWeight,.6,'display weights remain readable');
 }
});

test('Black Berry imports and breeds as its own prefab species, never with another berry',()=>{
 const names=PLANT_CROPS.map(c=>c.name);
 const imported=parsePlantImport('<plants><plant crop="Black Berry" genes="XXXXXX"/><plant crop="Black Berry" genes="GGGGGG"/></plants>','Hemp',names);
 assert.equal(imported.skipped,0);assert.equal(imported.plants.length,2);
 const routes=findBreedingRoutes(imported.plants,'6G',12,2);
 assert.ok(routes.some(r=>r.exact&&r.genes==='GGGGGG'&&r.chance===1));
 assert.throws(()=>simulateCross(imported.plants[0],[{crop:'Blue Berry',genes:'GGGGGG'}]),/same plant type/);
});

test('unknown crop types cannot silently receive an unverified inheritance profile',()=>{
 const unknown={crop:'Unknown crop',genes:'GGGGGG'};
 assert.throws(()=>simulateCross(unknown,[unknown]),/supported plant type/);
 assert.throws(()=>findBreedingRoutes([unknown],'6G'),/supported plant type/);
});
