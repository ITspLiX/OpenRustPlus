import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import protobuf from 'protobufjs';
import {createRequire} from 'node:module';
import {CompanionClient,pairingEndpoint} from '../src/companion-client.js';
import {RustManager} from '../src/rust.js';
const require=createRequire(import.meta.url),id='11111111-2222-4333-8444-555555555555';
test('modern pairing resolves server UUID while legacy IP/app port stays supported',()=>{
 assert.deepEqual(pairingEndpoint({id}),{companionId:id,ip:id,port:'companion'});
 assert.deepEqual(pairingEndpoint({ip:'192.0.2.1',port:28082}),{ip:'192.0.2.1',port:'28082'});
 for(const body of [{},{id:'../secret'},{ip:'host/path',port:80},{ip:'host',port:'undefined'},{ip:'host',port:70000}])assert.throws(()=>pairingEndpoint(body));
 const app={data:{servers:[{id:'saved',name:'Existing',accountId:'owner',playerId:'123',port:'undefined',devices:[{entityId:1}]}]},save(){}};
 const rust=new RustManager({app,settings:{data:{}},heat:{}});
 const repaired=rust.upsertServer({...pairingEndpoint({id}),name:'Existing',accountId:'owner',playerId:'123',playerToken:'4'});
 assert.equal(repaired.id,'saved');assert.equal(app.data.servers.length,1);assert.equal(repaired.devices[0].entityId,1);
 assert.throws(()=>rust.upsertServer({name:'Missing'}),/Incomplete/);
});
test('companion transport pins token to Facepunch subprotocol and decodes omitted zero queue',async()=>{
 const root=await protobuf.load(require.resolve('@liamcottle/rustplus.js/rustplus.proto'));
 const reply=root.lookupType('AppMessage').encode({response:{seq:1,info:{name:'Real-shaped server',headerImage:'',url:'',map:'Procedural Map',mapSize:3750,wipeTime:1,players:73,maxPlayers:200}}}).finish();
 let socket;
 const client=new CompanionClient(id,'private-auth','76561198000000001','123',(url,protocols,options)=>{
  assert.equal(url,`wss://companion-rust.facepunch.com/socket/${id}`);assert.ok(!url.includes('private-auth'));
  assert.deepEqual(protocols,['rustplus.auth.v1',Buffer.from('private-auth').toString('base64url')]);assert.equal(options.followRedirects,false);
  socket=new EventEmitter();socket.send=()=>setImmediate(()=>socket.emit('message',reply));socket.terminate=()=>{};
  setImmediate(()=>socket.emit('open'));return socket;
 });
 const ready=once(client,'connected');client.connect();await ready;
 const response=await client.sendRequestAsync({getInfo:{}},1000);
 assert.equal(response.info.name,'Real-shaped server');assert.equal(response.info.queuedPlayers,0);
 socket.send=()=>setImmediate(()=>socket.emit('message',root.lookupType('AppMessage').encode({response:{seq:2,teamInfo:{leaderSteamId:'76561198000000001',members:[{steamId:'76561198000000001',name:'Offline member',x:1,y:2,spawnTime:1}]}}}).finish()));
 const team=await client.sendRequestAsync({getTeamInfo:{}},1000);
 assert.equal(team.teamInfo.members[0].isOnline,false);assert.equal(team.teamInfo.members[0].deathTime,0);
 const error=once(client,'error');socket.emit('message',Buffer.from([255]));assert.match((await error)[0].message,/Invalid Rust/);
 client.disconnect();
});
test('disconnect while schema loads cannot start a late companion socket',async()=>{
 let opened=false;const client=new CompanionClient(id,'private-auth','123','4',()=>{opened=true;});
 client.connect();client.disconnect();await new Promise(resolve=>setTimeout(resolve,30));assert.equal(opened,false);
 assert.throws(()=>new CompanionClient('../bad','token','123','4'));
 assert.throws(()=>new CompanionClient(id,'','123','4'));
});
