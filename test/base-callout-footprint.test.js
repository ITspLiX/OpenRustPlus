import test from 'node:test';
import assert from 'node:assert/strict';
import {monumentCalloutLayoutForToken,monumentCalloutWorldPosition} from '../public/map-callouts.js';
test('Abandoned Military Base reference labels stay within the marked compound instead of spreading across neighboring grids',()=>{
 const entry=monumentCalloutLayoutForToken('abandoned_military_base_display_name');
 const site={x:809.4300537109375,y:2432.3543090820312};
 const positions=entry.points.map(p=>monumentCalloutWorldPosition(site,entry,p,259.5570983886719));
 assert.equal(positions.length,6);
 for(const p of positions) assert.ok(Math.hypot(p.x-site.x,p.y-site.y)<70,'label remains near the compound');
 const xs=positions.map(p=>p.x),ys=positions.map(p=>p.y);
 assert.ok(Math.max(...xs)-Math.min(...xs)<110);
 assert.ok(Math.max(...ys)-Math.min(...ys)<120);
});
