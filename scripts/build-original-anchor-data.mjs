import fs from 'node:fs/promises';
import { originalMonumentAnchors } from '../public/monument-anchors.js';
import { ORIGINAL_MONUMENT_DATA } from '../public/monument-anchor-data.js';
const definitions = [];
for (const [token, id] of [['train_yard',4273840478],['power_plant',158704173],['water_treatment',3422899798]]) {
  const data = originalMonumentAnchors({ token, x: 0, y: 0 }, [{ id, x: 0, y: 0, rotation: 0 }]);
  definitions.push({ ...ORIGINAL_MONUMENT_DATA.find(entry=>entry.prefabId===id), prefabId: id, tokenPrefixes: [token.replaceAll('_','')], points: data.points });
}
const rules = [
  [2,'harbor_2.prefab',2958463062,['harbor2'],[['^crane_tower$','CRANE'],['^corridor_train_tunnel_entrance','TRAIN TUNNEL']]],
  [4,'harbor_1.prefab',3348191966,['harbor'],[['^crane_tower$','CRANE'],['^corridor_train_tunnel_entrance','TRAIN TUNNEL']]],
  [11,'military_tunnel_1.prefab',72186600,['militarytunnel'],[['^watch_tower_[a-z]$','WATCHTOWER'],['^mine_tnl_entrance$','CAVE ENTRANCE'],['^tunnel.single.entrance$','MAIN TUNNEL ENTRANCE'],['^corridor_train_tunnel_entrance','TRAIN TUNNEL']]],
  [15,'arctic_research_base_a.prefab',3968358155,['arcticbase','arcticresearch'],[['^dome_radar_a$','GOLF BALL'],['^wind_turbine_base$','WIND TURBINE'],['^comms_tower$','COMMS TOWER']]],
  [15,'excavator_1.prefab',1309495556,['excavator','giantexcavator'],[['^bucket_excavator$','MAIN EXCAVATOR'],['^excavator_cabin_a','CABIN'],['^corridor_train_tunnel_entrance','TRAIN TUNNEL']]],
  [16,'junkyard_1.prefab',2200048243,['junkyard'],[['^oilrig_crane$','BROKEN CRANE'],['^dish_radio$','SAT DISH'],['^bucket_excavator_control$','EXCAVATOR CONTROL']]],
  [16,'sphere_tank.prefab',3903103539,['dome'],[['^spheretank_storage_tank$','FUEL TANK'],['^exterior_crane$','CRANE']]],
  [17,'satellite_dish.prefab',182769745,['satellitedish'],[['^dish_base$','SATELLITE DISH'],['^power_generator_a$','POWER GENERATOR']]],
  [17,'oilrig_2.prefab',2839094107,['largeoilrig','oilriglarge'],[['^helipad$','HELIPAD'],['^oilrig_crane','CRANE'],['^oilrig_moon_pool_crane$','MOON POOL CRANE']]],
];
for (const [scene, root, prefabId, tokenPrefixes, patterns] of rules) {
  const { anchors } = JSON.parse(await fs.readFile(`../Versions/monument-scenes/scene-${scene}/anchors.json`, 'utf8'));
  const points = [];
  for (const anchor of anchors) {
    if (!anchor.root.toLowerCase().endsWith('/'+root.toLowerCase())) continue;
    const rule = patterns.find(([pattern]) => new RegExp(pattern,'i').test(anchor.name)); if (!rule) continue;
    const { x: localX, z: localZ } = anchor.position;
    if (points.some((p) => p.text === rule[1] && Math.hypot(p.localX-localX,p.localZ-localZ)<3)) continue;
    points.push({ text: rule[1], localX, localZ, sourceObject: anchor.name });
  }
  if (!points.length) throw new Error(`No verified objects for ${root}`);
  definitions.push({ prefabId, tokenPrefixes, sourceRoot: root, sourceScene: scene, points });
}
// Original collection buckets: extraction follows each Transform to excavator_1.prefab.
{
  const { anchors } = JSON.parse(await fs.readFile('../Versions/excavator-output-anchors.json', 'utf8'));
  const excavator = definitions.find((entry) => entry.prefabId === 1309495556);
  anchors.forEach((anchor, index) => {
    if (!anchor.root.endsWith('/excavator_1.prefab') || anchor.name !== 'terrain_output_bucket') throw new Error('Unexpected excavator output source');
    excavator.points.push({ text: 'ORE OUTPUT ' + (index + 1), localX: anchor.position.x, localZ: anchor.position.z, sourceObject: anchor.name });
  });
}
// Additional puzzle objects checked individually against their prefab roots.
const add = (id, point) => {
  const entry = definitions.find((item) => item.prefabId === id);
  const existing = entry.points.findIndex((item) => item.sourceObject === point.sourceObject && Math.hypot(item.localX-point.localX,item.localZ-point.localZ)<1);
  // Later surveyed registrations carry exact source IDs and must survive a
  // legacy catalogue rebuild, including their current labels/calibration keys.
  if (existing >= 0) { if (!entry.points[existing].sourceObjectId) entry.points[existing] = point; } else entry.points.push(point);
};
add(4273840478, { text: 'PUZZLE TOWER / GENERATOR', localX: 109.39701, localZ: -46.825012, sourceObject: 'power_generator_a' });
for (const [text,localX,localZ,sourceObject] of [['PUZZLE ROOM 1',-31.03,12.899994,'PuzzleRoom1_1'],['PUZZLE ROOM 2',45.666,7.075989,'PuzzleRoom2'],['TRAIN TUNNEL',-70.55,6.34,'corridor_train_tunnel_entrance_b']]) add(4273840478,{text,localX,localZ,sourceObject});
add(158704173, { text: 'KEYCARD SPAWN', localX: -31.24, localZ: 13.029, sourceObject: 'card_spawner_red' });
add(158704173, { text: 'RECYCLER', localX: -20.400002, localZ: 12.167001, sourceObject: 'red_recycler_signal_lights' });
add(3422899798, { text: 'RED CARD SPAWN', localX: 67.331, localZ: 20.268, sourceObject: 'card_spawner_red' });
add(3422899798, { text: 'RECYCLER', localX: 23.848, localZ: -18.038, sourceObject: 'red_recycler_signal_lights' });
add(182769745, { text: 'BLUE CARD SPAWN', localX: -27.95651, localZ: -22.878033, sourceObject: 'card_spawner_blue' });
definitions.push({ prefabId:3257319375,tokenPrefixes:['sewer'],sourceRoot:'radtown_small_3.prefab',sourceScene:17,points:[
  {text:'BLUE CARD SPAWN',localX:-32.478004,localZ:-37.612,sourceObject:'card_spawner_blue'},
  {text:'SEWER ROOM A',localX:18.25,localZ:-56,sourceObject:'sewer_bigroom_a'},
  {text:'SEWER ROOM B',localX:-19.25,localZ:-51.5,sourceObject:'sewer_bigroom_b'},
] });
for(const entry of ORIGINAL_MONUMENT_DATA)if(!definitions.some(candidate=>candidate.prefabId===entry.prefabId))definitions.push(entry);
await fs.writeFile('public/monument-anchor-data.js', '// Original Rust scene Transform landmarks; see scripts/build-original-anchor-data.mjs and update-*-anchors.mjs.\nexport const ORIGINAL_MONUMENT_DATA = '+JSON.stringify(definitions,null,2)+';\n');
console.log(`${definitions.length} monument types, ${definitions.reduce((n,d)=>n+d.points.length,0)} original landmarks.`);
