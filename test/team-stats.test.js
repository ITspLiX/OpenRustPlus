import test from 'node:test';import assert from 'node:assert/strict';
import {createTeamStats,teamStatsChat} from '../src/team-stats.js';import {parseLeaderboardRows,validateStatsQuery} from '../src/rfn-scraper.js';
const id='76561198000000001';
const rust=()=>({s:{serverId:'a',info:{name:'RustForNoobs Monthly Quad EU',seed:1},team:{members:[{steamId:id,name:'One'}]}}});
test('team stats cache coalesces requests, preserves Steam identity and separates wipe/server scopes',async()=>{
 let calls=0,time=0;const r=rust(),client=createTeamStats({rust:r,now:()=>time,serviceUrl:'http://collector',fetchFn:async(u,o)=>{calls++;const q=JSON.parse(o.body);await new Promise(resolve=>setTimeout(resolve,5));return {ok:true,json:async()=>({range:q.range,updatedAt:time,members:q.members.map(m=>({...m,stats:{kills:8,deaths:4}}))})};}});
 const [a,b]=await Promise.all([client.get(),client.get()]);assert.equal(calls,1);assert.deepEqual(a,b);assert.equal(a.members[0].steamId,id);await client.get();assert.equal(calls,1);await client.get('lifetime');assert.equal(calls,2);r.s.info.seed=2;await client.get();assert.equal(calls,3);time=700000;await client.get();assert.equal(calls,4);assert.match(teamStatsChat(a),/8 K \/ 4 D \/ 2.00 KD/);
});
test('unsupported servers and missing source never invent zero statistics',async()=>{
 const r=rust();r.s.info.name='Other server';const client=createTeamStats({rust:r,serviceUrl:'http://collector',fetchFn:()=>{throw Error('must not fetch');}});const data=await client.get();assert.equal(data.status,'unsupported');assert.equal(data.members[0].stats,null);assert.match(teamStatsChat(data),/RustForNoobs/);
 const bad=createTeamStats({rust:rust(),serviceUrl:'http://collector',fetchFn:async()=>{throw Error('offline');}});assert.equal((await bad.get()).status,'unavailable');
});
test('leaderboard numeric fields and malformed team queries are validated',()=>{
 assert.throws(()=>validateStatsQuery({range:'bad',members:[]}));assert.throws(()=>validateStatsQuery({range:'wipe',members:[{steamId:'not-a-steamid'}]}));
 const row=parseLeaderboardRows([['1','One','1.234','56','22','9','8','2','1','40']])[0];assert.equal(row.kills,1234);assert.equal(row.deaths,56);assert.equal(row.scientists,8);assert.equal(parseLeaderboardRows([['incomplete']]).length,0);
});
