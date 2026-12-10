import test from 'node:test';
import assert from 'node:assert/strict';
import {RustManager} from '../src/rust.js';
const manager=()=>new RustManager({app:{data:{servers:[]},save(){}},settings:{data:{}},heat:{},demo:false});
test('queued Rust requests cannot run against a replacement connection',async()=>{
  const rust=manager();let resume,sent=0;
  rust.client={sendRequestAsync:async()=>{sent++;}};
  rust.limit=()=>new Promise(resolve=>{resume=resolve;});
  const pending=rust.req({getMap:{}});
  rust.client={sendRequestAsync:async()=>{sent++;}};resume();
  await assert.rejects(pending,/connection changed/);assert.equal(sent,0);
});
test('late Rust responses are discarded and disconnect clears visible server state',async()=>{
  const rust=manager();let finish;
  rust.limit=async()=>{};
  rust.client={sendRequestAsync:()=>new Promise(resolve=>{finish=resolve;})};
  const pending=rust.req({getMap:{}});await Promise.resolve();
  Object.assign(rust.s,{map:{width:100},mapImg:Buffer.from('old'),info:{seed:1},team:{members:[{name:'Old'}]},markers:[{}],shops:[{}]});
  const version=rust.s.mapVersion;rust.disconnect();finish({map:{jpgImage:Buffer.from('late')}});
  await assert.rejects(pending,/connection changed/);
  for(const key of ['map','mapImg','info'])assert.equal(rust.s[key],null);
  assert.deepEqual(rust.s.team.members,[]);assert.deepEqual(rust.s.markers,[]);assert.deepEqual(rust.s.shops,[]);assert.ok(rust.s.mapVersion>version);
});
