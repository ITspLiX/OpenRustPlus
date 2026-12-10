import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const Parser=require('@liamcottle/push-receiver/src/parser.js');
const constants=require('@liamcottle/push-receiver/src/constants.js');
// Fixed bytes produced with the original protobuf 6 receiver before upgrading.
const login=Buffer.from('0a086c6f67696e2d6f6b40959aef3a','hex');
const notification=Buffer.from('1a0872757374706c75732a1c636f6d2e6661636570756e63682e727573742e636f6d70616e696f6e3a2a0a04626f647912227b2274797065223a22736572766572222c226970223a223139322e302e322e31227d4a09666978747572652d31','hex');
test('push receiver reads original wire messages across fragmented TCP data',async()=>{
  await Parser.init();
  for(const fragment of [1,2,7,999]){
    const socket=new EventEmitter(),parser=new Parser(socket),messages=[],errors=[];
    parser.on('message',m=>messages.push(m));parser.on('error',error=>errors.push(error));
    const wire=Buffer.concat([Buffer.from([41,constants.kLoginResponseTag,login.length]),login,Buffer.from([constants.kDataMessageStanzaTag,notification.length]),notification]);
    for(let i=0;i<wire.length;i+=fragment)socket.emit('data',wire.subarray(i,i+fragment));
    assert.deepEqual(errors,[]);assert.equal(messages.length,2);
    assert.equal(messages[0].object.id,'login-ok');assert.equal(messages[0].object.serverTimestamp,'123456789');
    assert.equal(messages[1].object.category,'com.facepunch.rust.companion');assert.equal(messages[1].object.persistentId,'fixture-1');
    assert.deepEqual(JSON.parse(messages[1].object.appData[0].value),{type:'server',ip:'192.0.2.1'});
    parser.destroy();assert.equal(socket.listenerCount('data'),0);
  }
});
