import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ORIGINAL_MONUMENT_DATA} from '../public/monument-anchor-data.js';
const manifestBytes=await fs.readFile('../Versions/game-manifest-assets.json');
const manifest=JSON.parse(manifestBytes).find(x=>x.name==='manifest')?.data;
const definitions=[
 {file:'powerplant',scene:5,root:'powerplant_1.prefab',id:158704173,choices:[
  [11917,'corridor_train_tunnel_entrance_b','TRAIN TUNNEL'],
  [5356,'power_generator_a','GENERATOR'],[10527,'power_generator_a','GENERATOR'],
 ]},
 {file:'water-treatment',scene:7,root:'water_treatment_plant_1.prefab',id:3422899798,choices:[
  [3439,'corridor_train_tunnel_entrance_b','TRAIN TUNNEL'],[7457,'power_generator_c','GENERATOR'],
  [4625,'industrial_sewage_tank_broken','BROKEN TANK'],[4680,'industrial_sewage_tank','SEWAGE TANK'],
  [7536,'industrial_sewage_tank_broken','BROKEN TANK'],[7544,'industrial_sewage_tank','SEWAGE TANK'],
  [9546,'industrial_sewage_tank','SEWAGE TANK'],[14772,'industrial_sewage_tank_broken','BROKEN TANK'],
  [14823,'industrial_sewage_tank','SEWAGE TANK'],
 ]},
];
const entries=structuredClone(ORIGINAL_MONUMENT_DATA),sources=[];
for(const definition of definitions){
 const bytes=await fs.readFile(`../Versions/${definition.file}-object-positions.json`),objects=JSON.parse(bytes);
 const sourceRoot='assets/bundled/prefabs/autospawn/monument/large/'+definition.root;
 if(manifest?.pooledStrings?.find(x=>x.str===sourceRoot)?.hash!==definition.id)throw Error('Monument prefab identity mismatch.');
 const entry=entries.find(x=>x.prefabId===definition.id);if(!entry)throw Error('Missing monument catalogue entry.');
 const points=definition.choices.map(([id,name,text])=>{
  const source=objects.find(x=>x.scene===definition.scene&&x.id===id);
  if(!source||source.name!==name||source.path.at(-1)!==sourceRoot||!source.position.every(Number.isFinite))throw Error('Unexpected source object '+id);
  return {text,localX:source.position[0],localZ:source.position[2],sourceObject:name,sourceObjectId:id};
 });
 for(const point of points){const index=entry.points.findIndex(x=>x.sourceObjectId===point.sourceObjectId||x.sourceObject===point.sourceObject&&Math.hypot(x.localX-point.localX,x.localZ-point.localZ)<.01);if(index<0)entry.points.push(point);else entry.points[index]=point;}
 entry.sourceRoot=definition.root;entry.sourceScene=definition.scene;
 sources.push({sourceRoot,sourceScene:definition.scene,prefabId:definition.id,objectsSha256:createHash('sha256').update(bytes).digest('hex'),points});
}
await fs.writeFile('public/monument-anchor-data.js','// Original Rust scene Transform landmarks; see scripts/build-original-anchor-data.mjs and update-*-anchors.mjs.\nexport const ORIGINAL_MONUMENT_DATA = '+JSON.stringify(entries,null,2)+';\n');
await fs.writeFile('public/utility-monument-anchor-provenance.json',JSON.stringify({manifestExportSha256:createHash('sha256').update(manifestBytes).digest('hex'),sources},null,2)+'\n');
console.log(`${sources.reduce((sum,x)=>sum+x.points.length,0)} utility landmarks registered; ${entries.reduce((sum,x)=>sum+x.points.length,0)} physical non-Launch anchors total.`);
