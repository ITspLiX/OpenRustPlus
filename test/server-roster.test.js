import test from 'node:test';import assert from 'node:assert/strict';import dgram from 'node:dgram';
import {queryA2SPlayers,parseA2SPlayers} from '../src/a2s-players.js';import {createServerRoster} from '../src/server-roster.js';
function packet(name='Raider'){const text=Buffer.from(name+'\0'),packet=Buffer.alloc(7+text.length+8);packet.writeInt32LE(-1,0);packet[4]=0x44;packet[5]=1;packet[6]=0;text.copy(packet,7);packet.writeInt32LE(4,7+text.length);packet.writeFloatLE(120,11+text.length);return packet;}
test('real UDP A2S challenge and reversed split response produce names, not fabricated Steam IDs',async t=>{
 const socket=dgram.createSocket('udp4');await new Promise(r=>socket.bind(0,'127.0.0.1',r));t.after(()=>socket.close());
 socket.on('message',(request,remote)=>{if(request.readInt32LE(5)===-1){const challenge=Buffer.from([255,255,255,255,65,1,2,3,4]);socket.send(challenge,remote.port,remote.address);}else{assert.deepEqual(request.subarray(5),Buffer.from([1,2,3,4]));const response=packet(),halves=[response.subarray(0,12),response.subarray(12)];for(const i of [1,0]){const header=Buffer.alloc(12);header.writeInt32LE(-2);header.writeUInt32LE(123,4);header[8]=2;header[9]=i;header.writeUInt16LE(1248,10);socket.send(Buffer.concat([header,halves[i]]),remote.port,remote.address);}}});
 const players=await queryA2SPlayers('127.0.0.1',socket.address().port);assert.deepEqual(players,[{index:0,name:'Raider',score:4,durationSeconds:120}]);assert.throws(()=>parseA2SPlayers(packet().subarray(0,9)),/Truncated/);
});
test('roster deduplicates polling, tracks names per server and preserves presence on query failure',async t=>{
 let clock=100000,calls=0,rows=[{index:0,name:'Raider',score:0,durationSeconds:10}],fail=false;const events=[];
 const app={data:{},save(){}},rust={connected:true,s:{serverId:'one'},event:(...args)=>events.push(args)};
 const roster=createServerRoster({app,rust,now:()=>clock,query:async()=>{calls++;if(fail)throw Error('query failed');return rows;}});t.after(roster.stop);
 assert.equal((await roster.get()).status,'not_configured');roster.configure({host:'203.0.113.10',port:28015});
 const [a,b]=await Promise.all([roster.get(),roster.get()]);assert.equal(calls,1);assert.deepEqual(a,b);await roster.track(a.players[0].key);assert.equal(roster.list()[0].online,true);
 clock+=31000;fail=true;assert.equal((await roster.get()).status,'error');assert.equal(roster.list()[0].online,true);assert.equal(events.length,0);
 clock+=31000;fail=false;rows=[];await roster.get();assert.equal(roster.list()[0].online,false);assert.equal(events.length,1);
 rust.s.serverId='two';assert.equal((await roster.get()).status,'not_configured');assert.deepEqual(roster.list(),[]);
 rust.s.serverId='one';assert.equal(roster.list().length,1);
});
test('same-name players are visible but cannot be tracked as an identified person',async t=>{
 const app={data:{},save(){}},rust={connected:true,s:{serverId:'one'}};const roster=createServerRoster({app,rust,query:async()=>[{name:'Same',durationSeconds:1},{name:'Same',durationSeconds:2}]});t.after(roster.stop);roster.configure({host:'203.0.113.10',port:28015});const result=await roster.get();assert.equal(result.players.length,2);assert.ok(result.players.every(p=>!p.trackable));await assert.rejects(roster.track(result.players[0].key),/ambiguous/);
});
