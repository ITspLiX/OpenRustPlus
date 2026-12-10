import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {iconFor} from '../src/items.js';
test('every item in the supplied Conveyor templates has a genuine locally bundled PNG',()=>{
 const root=new URL('../public/assets/items/',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root)));
 assert.equal(manifest.icons.length,1059);const byShort=new Map(manifest.icons.map(i=>[i.short,i]));
 for(const item of JSON.parse(fs.readFileSync(new URL('../src/data/conveyor-items.json',import.meta.url))).items)assert.ok(byShort.has(item.short),'Missing catalogue artwork: '+item.short);
 const {presets}=JSON.parse(fs.readFileSync(new URL('../public/conveyor-presets/index.json',import.meta.url)));
 for(const preset of presets)for(const row of JSON.parse(fs.readFileSync(new URL('../public/conveyor-presets/'+preset.file,import.meta.url))))if(row.TargetItemName)assert.ok(byShort.has(row.TargetItemName),row.TargetItemName);
 for(const icon of manifest.icons){const bytes=fs.readFileSync(new URL(icon.file,root));assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));assert.equal(createHash('sha256').update(bytes).digest('hex'),icon.sha256);assert.match(icon.source,/^local-rust:/);if(icon.source.startsWith('local-rust:Bundles/items/'))assert.equal(icon.source,'local-rust:Bundles/items/'+icon.file);else assert.ok(icon.spritePathId&&icon.texturePathId);}
});
test('item icon service returns bundled real artwork without a network call and rejects invalid paths',async()=>{
 const previous=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Bundled icons must not need network');};
 try{const expected=fs.readFileSync(new URL('../public/assets/items/rifle.ak.png',import.meta.url));assert.deepEqual(await iconFor('rifle.ak'),expected);assert.equal(await iconFor('../secret/file'),null);}finally{globalThis.fetch=previous;}
});
