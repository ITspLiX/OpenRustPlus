import test from 'node:test';
import assert from 'node:assert/strict';
import {RustManager} from '../src/rust.js';
function setup(){
  const device={entityId:7,type:'switch',name:'Gate',value:false};
  const rust=new RustManager({app:{data:{servers:[{id:'a',devices:[device]},{id:'b',devices:[]}]},save(){}},settings:{data:{}},heat:{}});
  Object.assign(rust.s,{serverId:'a',status:'connected'});return {rust,device};
}
test('duplicate switch commands share one request and conflicting commands wait',async()=>{
  const {rust,device}=setup();let complete,calls=0;const events=[];
  rust.req=()=>{calls++;return new Promise(resolve=>{complete=resolve;});};
  rust.on('device',d=>events.push({pending:rust.isSwitchPending(d.entityId),value:d.value}));
  const first=rust.setSwitch(7,true),duplicate=rust.setSwitch(7,true);
  assert.equal(calls,1);assert.equal(device.value,false);assert.equal(rust.isSwitchPending(7),true);
  await assert.rejects(rust.setSwitch(7,false),/already pending/);
  complete({success:{}});await Promise.all([first,duplicate]);
  assert.equal(device.value,true);assert.equal(rust.isSwitchPending(7),false);
  assert.deepEqual(events,[{pending:true,value:false},{pending:false,value:true}]);
  assert.equal('pending' in device,false);
});
test('failed switches retain confirmed values, clear pending state and allow retry',async()=>{
  const {rust,device}=setup();rust.req=async()=>{throw Error('Timeout');};
  await assert.rejects(rust.setSwitch(7,true),/Timeout/);assert.equal(device.value,false);assert.equal(rust.isSwitchPending(7),false);
  rust.req=async()=>({success:{}});await rust.setSwitch(7,true);assert.equal(device.value,true);assert.equal(device.error,null);
  await assert.rejects(rust.setSwitch(7,'false'),/true or false/);
  rust.s.status='idle';await assert.rejects(rust.setSwitch(7,false),/Connect/);
});
test('late switch responses cannot publish a previous server device into the new dashboard',async()=>{
  const {rust,device}=setup();let complete;const events=[];
  rust.req=()=>new Promise(resolve=>{complete=resolve;});rust.on('device',d=>events.push(d));
  const pending=rust.setSwitch(7,true);events.length=0;rust.s.serverId='b';complete({success:{}});
  await assert.rejects(pending,/server changed/);assert.equal(device.value,false);assert.equal(events.length,0);
});
