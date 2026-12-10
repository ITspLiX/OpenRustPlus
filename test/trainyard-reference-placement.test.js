import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceCalloutsForLayout,monumentCalloutLayoutForToken} from '../public/map-callouts.js';
import {originalMonumentAnchors} from '../public/monument-anchors.js';
test('Train Yard never mixes unregistered guide labels with original scene anchors',()=>{
 const entry=monumentCalloutLayoutForToken('train_yard');
 const original=originalMonumentAnchors({token:'train_yard',x:0,y:0},[{id:4273840478,x:0,y:0,rotation:311.532}]);
 assert.ok(original.points.length>=6);
 assert.deepEqual(referenceCalloutsForLayout(entry,original),[]);
 assert.deepEqual(referenceCalloutsForLayout(entry,null),[]);
});
