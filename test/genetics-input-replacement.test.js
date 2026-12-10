import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPlantBatch,breedingInputSignature} from '../public/genetics-input.js';
import {parsePlantImport,calculateBreedingPlan} from '../public/genetics-engine.js';
const clones=genes=>genes.map((genes,i)=>({id:'c'+i,name:'Clone '+i,crop:'Hemp',genes}));
test('new pasted list replaces existing 22-clone input without requiring Clear',()=>{
 const old=clones(Array(22).fill('HYYXGY')),incoming=clones(['GGGGGG','YYYYYY']);
 assert.deepEqual(applyPlantBatch(old,incoming).map(p=>p.genes),['GGGGGG','YYYYYY']);assert.equal(old.length,22);
 assert.equal(applyPlantBatch(old,incoming,{mode:'append'}).length,24);
 assert.throws(()=>applyPlantBatch(old,clones(['GGGGGG','YYYYYY','HHHHHH']),{mode:'append'}),/Only 2 slots/);
 assert.equal(old.length,22);
});
test('oversize and invalid imports do not partially overwrite input',()=>{
 const old=clones(['GGGGGG']);assert.throws(()=>applyPlantBatch(old,clones(Array(25).fill('YYYYYY'))),/Nothing was imported/);assert.throws(()=>applyPlantBatch(old,clones(['ABCDEF'])),/not changed/);assert.throws(()=>applyPlantBatch(old,[]),/not changed/);assert.equal(old[0].genes,'GGGGGG');
 assert.equal(parsePlantImport('GGGGGGG\nYYYYYY').skipped,1);
});
test('changing actual imported genes changes the computed best result for the same goal',()=>{
 const first=calculateBreedingPlan(clones(['GGGGGG','YYYYYY']),'YYYYYY',1,2,{stopAtGoal:false});
 const second=calculateBreedingPlan(clones(['XXXXXX','XXXXXX']),'YYYYYY',1,2,{stopAtGoal:false});
 assert.equal(first[0].routes[0].genes,'YYYYYY');assert.equal(first[0].routes[0].exact,true);
 assert.equal(second[0].routes[0].genes,'XXXXXX');assert.equal(second[0].routes[0].exact,false);assert.equal(second[0].routes[0].goalMatches,0);
});
test('input snapshot signature changes for genes, target and computation settings',()=>{
 const a=clones(['GGGGGG']),settings={maxNeighbors:4};const key=breedingInputSignature(a,'GGGYYY',settings);
 assert.notEqual(breedingInputSignature(clones(['YYYYYY']),'GGGYYY',settings),key);assert.notEqual(breedingInputSignature(a,'YYYYYY',settings),key);assert.notEqual(breedingInputSignature(a,'GGGYYY',{maxNeighbors:2}),key);
});

test('imports spaced manual sequences and XML self-closing gene slots without changing slot order',()=>{
 assert.deepEqual(parsePlantImport('G Y H W X Y\ng,g,g,y,y,y').plants.map(p=>p.genes),['GYHWXY','GGGYYY']);
 const xml='<plants><plant crop="Black Berry"><genes>'+[...'GYHWXY'].map(g=>'<gene value="'+g+'"/>').join('')+'</genes></plant></plants>';
 const parsed=parsePlantImport(xml);assert.equal(parsed.skipped,0);assert.equal(parsed.plants[0].genes,'GYHWXY');assert.equal(parsed.plants[0].crop,'Black Berry');
});
