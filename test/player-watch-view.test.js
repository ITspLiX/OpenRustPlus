import test from 'node:test';import assert from 'node:assert/strict';import {visibleWatchedPlayers} from '../public/player-watch-view.js';
test('watch list searches real names and IDs, filters states and puts this-server players first without mutating data',()=>{
 const rows=[{name:'Unknown',steamId:'3',status:'unknown'},{name:'Online',steamId:'2',status:'steam_online'},{name:'Here',steamId:'1',status:'on_server'}];assert.deepEqual(visibleWatchedPlayers(rows).map(p=>p.steamId),['1','2','3']);assert.equal(rows[0].steamId,'3');assert.equal(visibleWatchedPlayers(rows,{query:' onl '})[0].steamId,'2');assert.equal(visibleWatchedPlayers(rows,{query:'1'})[0].name,'Here');assert.equal(visibleWatchedPlayers(rows,{status:'unknown'}).length,1);
});
