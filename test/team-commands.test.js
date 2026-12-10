import test from 'node:test';import assert from 'node:assert/strict';import {createCommands} from '../src/commands.js';
test('navigation commands use actual online positions and never substitute absent coordinates',async()=>{const replies=[];const rust={s:{info:{name:'Example',players:10,maxPlayers:100,queued:3},team:{members:[{steamId:'a',name:'Alice',x:0,y:0,grid:'A1',isOnline:true},{steamId:'b',name:'Bob',x:300,y:400,isOnline:true}]}},devices:[],isOwnEcho:()=>false,sendChat:t=>replies.push(t)};const c=createCommands({data:{}},rust,{data:{commandsEnabled:true,prefix:'!',disabledCommands:[],botTag:''}},{});for(const message of ['!queue','!server','!distance Bob','!pos'])await c.handle({steamId:'a',name:'Alice',message});assert.match(replies[0],/3/);assert.match(replies[1],/Example: 10\/100/);assert.match(replies[2],/500 m.*37° NE/);assert.equal(replies[3],'Alice: A1');await c.handle({steamId:'b',name:'Bob',message:'!distance missing'});assert.match(replies[4],/current position/);});

test('leader promotion sends the full SteamID64 through the Rust+ protobuf',async()=>{
  const { RustManager } = await import('../src/rust.js');
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const protobuf = createRequire(require.resolve('@liamcottle/rustplus.js'))('protobufjs');
  const schema = await protobuf.load(require.resolve('@liamcottle/rustplus.js/rustplus.proto'));
  const request = schema.lookupType('AppRequest');
  const steamId = '76561198000000003';
  await RustManager.prototype.promote.call({req(data) {
    const payload = request.encode({seq:1,playerId:'76561198000000000',playerToken:1,...data}).finish();
    assert.equal(request.decode(payload).promoteToLeader.steamId.toString(),steamId);
  }},steamId);
});

test('clan commands reply to clan and keep team controls restricted', async () => {
  const clan = [], team = [], switched = [];
  const rust = {
    s: { info: { queued: 2 }, team: { members: [{ steamId: 'member' }] } },
    devices: [{ entityId: 1, name: 'Lights', type: 'switch', value: false }],
    isOwnEcho: () => false,
    sendClanChat: text => clan.push(text),
    sendChat: text => team.push(text),
    setSwitch: (id, value) => { switched.push(id); rust.devices[0].value = value; },
  };
  const commands = createCommands({ data: {}, audit() {} }, rust,
    { data: { commandsEnabled: true, prefix: '!', botTag: '[Bot]', disabledCommands: [] } }, {});
  await commands.handle({ steamId: 'clan-only', message: '!queue' }, 'clan');
  await commands.handle({ steamId: 'clan-only', message: '!on Lights' }, 'clan');
  await commands.handle({ steamId: 'member', message: '!on Lights' }, 'clan');
  assert.match(clan[0], /Queue: 2/);
  assert.match(clan[1], /requires membership/);
  assert.match(clan[2], /Lights/);
  assert.deepEqual(team, []);
  assert.deepEqual(switched, [1]);
});
