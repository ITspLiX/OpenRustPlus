import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {normalizeConveyorRules,gameConveyorFilter,parseConveyorImport} from '../public/conveyor-format.js';
import {conveyorCapacity,KEEP_LIT_MAX} from '../public/conveyor-containers.js';
const catalogue=JSON.parse(fs.readFileSync(new URL('../src/data/conveyor-items.json',import.meta.url))).items;

test('every original catalogue shortname survives native import and export including spaced game identifiers',()=>{
 for(const item of catalogue){
  const row={TargetCategory:null,MaxAmountInOutput:1,BufferAmount:0,MinAmountInInput:0,IsBlueprint:false,TargetItemName:item.short};
  assert.deepEqual(gameConveyorFilter(parseConveyorImport([row])),[row],item.short);
 }
 assert.ok(catalogue.some(item=>item.short==='military flamethrower'));
});

test('malformed JSON values cannot silently become quantities or Weapons category',()=>{
 for(const value of [true,false,[],[1],{},'', ' ', '1e2']) {
  assert.throws(()=>normalizeConveyorRules([{short:'wood',max:value}]),/Max/);
  assert.throws(()=>normalizeConveyorRules([{short:'',categoryId:value}]),/category/);
 }
 assert.equal(normalizeConveyorRules([{short:'wood',max:'100'}])[0].max,100);
 assert.equal(normalizeConveyorRules([{short:'',categoryId:'0'}])[0].categoryId,0);
});
test('all seven provided JSON/TXT presets round-trip every native field without row truncation',()=>{
 const {presets}=JSON.parse(fs.readFileSync(new URL('../public/conveyor-presets/index.json',import.meta.url)));
 assert.equal(presets.length,7);assert.equal(presets.reduce((sum,p)=>sum+p.ruleCount,0),110);
 for(const p of presets){const bytes=fs.readFileSync(new URL('../public/conveyor-presets/'+p.file,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256);const rows=JSON.parse(bytes);assert.deepEqual(gameConveyorFilter(parseConveyorImport(rows)),rows,p.originalFile);}
 assert.equal(presets.find(p=>p.id==='guns').ruleCount,30);
});
test('native Max, Buffer, Min and blueprint targets survive together; category zero is valid',()=>{
 const rows=[{TargetCategory:null,MaxAmountInOutput:512,BufferAmount:128,MinAmountInInput:64,IsBlueprint:true,TargetItemName:'ammo.rifle'},{TargetCategory:0,MaxAmountInOutput:4,BufferAmount:2,MinAmountInInput:1,IsBlueprint:false,TargetItemName:''}];assert.deepEqual(gameConveyorFilter(parseConveyorImport(rows)),rows);
 assert.throws(()=>normalizeConveyorRules(Array(31).fill(rows[0])),/1–30/);
 assert.throws(()=>normalizeConveyorRules([rows[0],rows[0]]),/Duplicate/);
 assert.throws(()=>normalizeConveyorRules([{...rows[0],BufferAmount:-1}]),/Buffer/);
 assert.throws(()=>normalizeConveyorRules([{...rows[0],IsBlueprint:'false'}]),/true or false/);
});
test('legacy ORP exports migrate to native limits and unlisted shortnames remain intact',()=>{
 const migrated=parseConveyorImport({format:'openrustplus-conveyor-filter',version:1,name:'Old',rules:[{itemId:-1211166256,short:'ammo.rifle',mode:'BUFFER',amount:128,keepLit:0}]});assert.equal(gameConveyorFilter(migrated)[0].BufferAmount,128);
 assert.equal(normalizeConveyorRules([{short:'future.item',max:5,buffer:2,min:1,isBlueprint:false}])[0].short,'future.item');
});
test('capacity uses real stack sizes, reserved input groups, and does not invent category capacity',()=>{
 const rules=normalizeConveyorRules([{short:'metal.ore',max:2001},{short:'wood',max:1000}]);
 const plan=conveyorCapacity({container:'furnace',slots:3,rules},catalogue);assert.equal(plan.groups.find(g=>g.id==='input').slots,2);assert.ok(plan.messages.some(m=>m.includes('3 slots')));
 const gun=conveyorCapacity({container:'fridge',slots:48,rules:normalizeConveyorRules([{short:'rifle.ak',max:1}])},catalogue);assert.ok(gun.messages.some(m=>m.includes('not accepted')));
 const unknown=conveyorCapacity({container:'large-box',slots:48,rules:normalizeConveyorRules([{categoryId:16,short:'',max:10}])},catalogue);assert.equal(unknown.limits.length,0);assert.ok(unknown.messages.length);
 assert.equal(KEEP_LIT_MAX['large-furnace']['metal.ore'],13);
});
