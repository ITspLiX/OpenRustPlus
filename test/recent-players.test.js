import test from 'node:test';import assert from 'node:assert/strict';import {parseRecentPlayers} from '../public/recent-players.js';
test('Steam recent list keeps real IDs and names without inventing server presence',()=>{
 const row={steamId:'76561198795627692',name:'玩家 <name>',appId:252490,playedAt:1800000000};
 const result=parseRecentPlayers(JSON.stringify({format:'orp-steam-recent-players',version:1,players:[row,row,{...row,steamId:'bad'},{...row,steamId:'76561198000000001',appId:480}]}));
 assert.deepEqual(result,[{steamId:row.steamId,name:row.name,playedAt:row.playedAt}]);assert.equal(result[0].online,undefined);assert.throws(()=>parseRecentPlayers('{}'),/export/);
});
