import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ORIGINAL_MONUMENT_DATA} from '../public/monument-anchor-data.js';
const [objectsFile='../Versions/trainyard-object-positions.json',manifestFile='../Versions/game-manifest-assets.json']=process.argv.slice(2);
const [bytes,manifestBytes]=await Promise.all([fs.readFile(objectsFile),fs.readFile(manifestFile)]);
const objects=JSON.parse(bytes),manifest=JSON.parse(manifestBytes).find(x=>x.name==='manifest')?.data;
const sourceRoot='assets/bundled/prefabs/autospawn/monument/large/trainyard_1.prefab';
if(manifest?.pooledStrings?.find(x=>x.str===sourceRoot)?.hash!==4273840478)throw Error('Train Yard prefab identity not verified.');
const choices=[
 [8143,'water_tower_industrial','WATER TOWER','Original water tower'],
 [6685,'coaling_tower','TRAIN CAR UNLOADER','Original coal/unloading structure; guide location 2'],
 [8912,'power_generator_a','SWITCH TOWER','Rooftop generator on the puzzle tower; guide location 8'],
 [2755,'PuzzleRoom1_1','GENERATOR ROOM / PUZZLE 1','First puzzle room in the small generator building; guide location 3'],
 [12390,'PuzzleRoom2','PUZZLE ROOM 2','Original second puzzle-room object'],
 [3808,'corridor_train_tunnel_entrance_b','TRAIN TUNNEL','Original underground train entrance; guide location 1'],
 [3658,'industrial_bld_h','MAIN BUILDING','Main industrial building; do not infer current card loot from the old guide'],
 [8150,'industrial_bld_f','REFINERY ROOM','Building next to the water tower identified as guide location 6'],
 [8946,'train_crane_a','BIG YELLOW · CLOSE','Front yellow gantry nearest the southern approach; guide location 10'],
 [9548,'train_crane_a','BIG YELLOW · FAR','Second yellow gantry beside the water-tower side; guide location 11'],
 [8237,'train_crane_a','REAR YELLOW CRANE','Third physical gantry behind the main building'],
];
const points=choices.map(([id,name,text,sourceRole])=>{
 const source=objects.find(x=>x.scene===6&&x.id===id);
 if(!source||source.name!==name||source.path.at(-1)!==sourceRoot||!source.position.every(Number.isFinite))throw Error('Unexpected Train Yard object '+id);
 return {text,localX:source.position[0],localZ:source.position[2],sourceObject:name,sourceObjectId:id,sourceRole};
});
const entries=ORIGINAL_MONUMENT_DATA.map(entry=>entry.prefabId===4273840478?{...entry,sourceRoot:'trainyard_1.prefab',sourceScene:6,points}:entry);
if(!entries.some(entry=>entry.prefabId===4273840478))throw Error('Train Yard catalogue entry missing.');
await fs.writeFile('public/monument-anchor-data.js','// Original Rust scene Transform landmarks; see scripts/build-original-anchor-data.mjs and update-*-anchors.mjs.\nexport const ORIGINAL_MONUMENT_DATA = '+JSON.stringify(entries,null,2)+';\n');
await fs.writeFile('public/trainyard-anchor-provenance.json',JSON.stringify({sourceRoot,sourceScene:6,prefabId:4273840478,objectsSha256:createHash('sha256').update(bytes).digest('hex'),manifestExportSha256:createHash('sha256').update(manifestBytes).digest('hex'),guide:'https://eip.gg/rust/guides/train-yard-monument/',note:'Guide image is oblique. Use original Transform coordinates; do not scale guide image coordinates into the map. Guide does not verify live loot or current puzzle item counts.',points},null,2)+'\n');
console.log(`${points.length} registered Train Yard anchors; ${entries.reduce((sum,entry)=>sum+entry.points.length,0)} non-Launch physical anchors total.`);
