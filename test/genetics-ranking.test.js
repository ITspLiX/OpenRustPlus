import test from 'node:test';
import assert from 'node:assert/strict';
import {rankedBreedingResults,compareBreedingRoutes} from '../public/genetics-engine.js';
const route=(genes,goalMatches,chance,score,neighbors=2)=>({genes,goalMatches,exact:goalMatches===6,chance,score,goalDistance:6-goalMatches,counts:{G:3,Y:3,H:0},ambiguousSlots:chance===1?[]:[0],center:{crop:'Hemp',genes:'XXXXXX'},neighbors:Array.from({length:neighbors},()=>({genes:'GGGYYY'}))});
test('best target match wins over a high custom score; chance breaks equal-fit ties',()=>{
 const exact=route('GGGYYY',6,.5,6),certain=route('GGGYYY',6,1,5),poor=route('HHHHHH',0,1,60);
 const sorted=[poor,exact,certain].sort(compareBreedingRoutes);
 assert.equal(sorted[0],certain);assert.equal(sorted[1],exact);assert.equal(sorted[2],poor);
});
test('best results are ranked across generations instead of putting generation one first',()=>{
 const first=route('GGYYYY',5,1,6),later=route('GGGYYY',6,1,6);
 const ranked=rankedBreedingResults([{generation:1,routes:[first]},{generation:2,routes:[later]}]);
 assert.equal(ranked[0].generation,2);assert.equal(ranked[0].genes,'GGGYYY');
 assert.deepEqual(rankedBreedingResults([{generation:1,routes:[first]}],{G:4}),[]);
});
test('equal-quality recipes prefer earlier generations and fewer plants',()=>{
 const a={...route('GGGYYY',6,1,6,4),generation:1},b={...route('GGGYYY',6,1,6,2),generation:1},c={...b,generation:2};
 assert.deepEqual([c,a,b].sort(compareBreedingRoutes),[b,a,c]);
});
