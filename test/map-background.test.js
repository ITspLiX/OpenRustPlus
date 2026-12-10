import test from 'node:test';
import assert from 'node:assert/strict';
import {mapOceanColor} from '../public/map-viewport.js';
test('Rust+ background accepts only an RGB color, with an ocean fallback for missing or invalid data',()=>{
 assert.equal(mapOceanColor('#123aBC'),'#123aBC');
 for(const value of [undefined,null,'','#fff','https://example.com/map.jpg','url(foo)','#123456;red',42,{}])assert.equal(mapOceanColor(value),'#1b5064');
});
