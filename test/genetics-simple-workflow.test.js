import test from 'node:test';
import assert from 'node:assert/strict';
import {requiredBreedingRecipes} from '../public/genetics-engine.js';
test('simple recipe prerequisites are shown in breeding order and shared clones appear once',()=>{
 const seed={id:'seed',genes:'XXXXXX'},first={id:'g1',genes:'GGXXXX',sourceRoute:{center:seed,neighbors:[seed]}},second={id:'g2',genes:'GGGYYY',sourceRoute:{center:first,neighbors:[first]}};
 const final={center:second,neighbors:[first,second]};
 assert.deepEqual(requiredBreedingRecipes(final).map(p=>p.id),['g1','g2']);
 assert.deepEqual(requiredBreedingRecipes({center:seed,neighbors:[seed]}),[]);
});
