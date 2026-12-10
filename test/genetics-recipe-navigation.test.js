import test from 'node:test';
import assert from 'node:assert/strict';
import {groupedBreedingResults,breedingRecipeText} from '../public/genetics-engine.js';
const route=(genes,chance,source='GGGGGG',crop='Hemp')=>({genes,chance,score:6,goalMatches:genes==='GGGYYY'?6:5,exact:genes==='GGGYYY',goalDistance:genes==='GGGYYY'?0:1,counts:{G:3,Y:3,H:0},ambiguousSlots:[],center:{crop,genes:'XXXXXX',name:'Center'},neighbors:[{id:source,name:'Source',genes:source}]});
test('results group by crop and ordered genotype, keep best recipe first and deduplicate later-generation copies',()=>{
 const a=route('GGGYYY',1),b=route('GGGYYY',.5,'YYYYYY'),other=route('GGYYYY',1),corn=route('GGGYYY',1,'GGGGGG','Corn');
 const groups=groupedBreedingResults([{generation:1,routes:[other,b,a,corn]},{generation:2,routes:[a]}]);
 assert.equal(groups.length,3);assert.equal(groups[0].genes,'GGGYYY');
 const hemp=groups.find(g=>g.key==='Hemp:GGGYYY');assert.equal(hemp.routes.length,2);assert.equal(hemp.routes[0].chance,1);assert.equal(hemp.routes[0].generation,1);
 assert.equal(groupedBreedingResults([{generation:1,routes:[a,b]}],{chance:75})[0].routes.length,1);
});
test('copied recipes include the actual prerequisite before the final recipe and retain repeated neighbors',()=>{
 const prerequisite=route('GGGGGG',1),result=route('GGGYYY',1);const source={id:'g1',name:'Gen 1 clone',genes:'GGGGGG',sourceRoute:prerequisite};
 result.neighbors=[source,source];result.generation=2;
 const text=breedingRecipeText(result);
 assert.match(text,/Result: GGGYYY/);assert.match(text,/Generation: 2/);assert.equal((text.match(/First breed Gen 1 clone/g)||[]).length,1);
 assert.ok(text.indexOf('First breed')<text.lastIndexOf('Center:'));assert.match(text,/Surrounding 2: Gen 1 clone GGGGGG/);
});
